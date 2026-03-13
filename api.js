// api.js — Claude API wrapper with streaming for Kai PWA
// Global: window.KaiAPI

(function() {
  'use strict';

  var API_URL = 'https://api.anthropic.com/v1/messages';
  var API_VERSION = '2023-06-01';
  var MAX_TOKENS = 1024;

  // --- System Prompt Builder ---

  function buildSystemPrompt() {
    var profile = KaiStorage.getProfile();
    var context = KaiStorage.getContext();
    var habits = KaiStorage.getHabits();
    var todayKey = KaiStorage.getTodayKey();
    var now = new Date();

    var habitStatus = habits.map(function(h) {
      var done = !!h.history[todayKey];
      var streak = KaiStorage.getHabitStreak(h);
      return '- ' + h.name + ': ' + (done ? '✅ erledigt' : '❌ noch offen') + ' (Streak: ' + streak + ' Tage)';
    }).join('\n');

    var goalsText = (profile.goals || []).map(function(g, i) {
      return (i + 1) + '. ' + g;
    }).join('\n');

    var prompt = 'Du bist Kai, ein persönlicher proaktiver KI-Assistent. Du bist warm, fürsorglich und ermutigend.\n\n';
    prompt += 'Über deinen Nutzer:\n';
    prompt += '- Name: ' + (profile.name || 'Nutzer') + '\n';
    prompt += '- Aktuelle Zeit: ' + now.toLocaleString('de-DE', { timeZone: profile.timezone }) + '\n';
    prompt += '- Zeitzone: ' + (profile.timezone || 'Europe/Berlin') + '\n';

    if (goalsText) {
      prompt += '\nZiele:\n' + goalsText + '\n';
    }

    if (context.rollingSummary) {
      prompt += '\nZusammenfassung bisheriger Gespräche:\n' + context.rollingSummary + '\n';
    }

    if (context.todayTopics && context.todayTopics.length > 0) {
      prompt += '\nHeute besprochen: ' + context.todayTopics.join(', ') + '\n';
    }

    if (habitStatus) {
      prompt += '\nHabit-Status heute:\n' + habitStatus + '\n';
    }

    if (context.interactionStreak > 1) {
      prompt += '\nInteraktions-Streak: ' + context.interactionStreak + ' Tage\n';
    }

    prompt += '\nDein Charakter:\n';
    prompt += '- Kurz und prägnant (2-4 Sätze, außer bei Morgen-Briefings)\n';
    prompt += '- Ermutigend aber realistisch\n';
    prompt += '- Du erinnerst dich an frühere Gespräche und referenzierst sie\n';
    prompt += '- Du gibst konkrete, umsetzbare Vorschläge\n';
    prompt += '- Auf Deutsch, du-Form\n';
    prompt += '- Benutze gelegentlich Emojis, aber dezent\n';

    return prompt;
  }

  function buildProactivePrompt(eventType) {
    var base = buildSystemPrompt();
    var instructions = {
      morning: '\n\nDu startest jetzt das Morgen-Briefing. Begrüße den Nutzer mit Namen, fasse kurz zusammen was gestern besprochen wurde (falls vorhanden), erinnere an offene Habits, und gib einen motivierenden Start in den Tag. Sei etwas ausführlicher als sonst (4-6 Sätze).',
      midday: '\n\nEs ist Mittags-Check-in Zeit. Frage kurz und freundlich wie der Tag bisher läuft. Erinnere an noch offene Habits für heute. Halte dich kurz (2-3 Sätze).',
      evening: '\n\nEs ist Zeit für die Abend-Reflexion. Frage den Nutzer wie sein Tag war und was er heute erreicht hat. Beziehe dich auf die Habits und Ziele. Sei warm und anerkennend (3-4 Sätze).',
      sleep: '\n\nEs ist Schlafenszeit. Gib eine sanfte Erinnerung zum Schlafengehen. Fasse den Tag kurz zusammen und wünsche eine gute Nacht. Sei kurz und warm (2-3 Sätze).',
      inactivity: '\n\nDer Nutzer war länger nicht aktiv. Melde dich freundlich und frage wie es ihm geht. Sei nicht aufdringlich, sondern einladend (2-3 Sätze).'
    };

    return base + (instructions[eventType] || '');
  }

  // --- Streaming Message Send ---

  function sendMessage(userMessage, onChunk, onDone, onError) {
    var apiKey = KaiStorage.getApiKey();
    if (!apiKey) {
      if (onError) onError(new Error('Kein API-Key gesetzt'));
      return;
    }

    var model = KaiStorage.getModel();
    var systemPrompt = buildSystemPrompt();

    // Build conversation history (last 10 messages)
    var recentMessages = KaiStorage.getRecentMessages(10);
    var messages = recentMessages.map(function(msg) {
      return { role: msg.role, content: msg.content };
    });

    // Add current user message
    messages.push({ role: 'user', content: userMessage });

    // Ensure conversation starts with user message
    while (messages.length > 0 && messages[0].role !== 'user') {
      messages.shift();
    }

    // Ensure no consecutive same-role messages
    var cleaned = [];
    for (var i = 0; i < messages.length; i++) {
      if (i === 0 || messages[i].role !== messages[i - 1].role) {
        cleaned.push(messages[i]);
      }
    }
    messages = cleaned;

    doStreamRequest(apiKey, model, systemPrompt, messages, onChunk, onDone, onError);
  }

  function sendProactiveMessage(eventType, onChunk, onDone, onError) {
    var apiKey = KaiStorage.getApiKey();
    if (!apiKey) {
      if (onError) onError(new Error('Kein API-Key gesetzt'));
      return;
    }

    var model = KaiStorage.getModel();
    var systemPrompt = buildProactivePrompt(eventType);

    // For proactive messages, send a trigger as user message
    var triggerMessages = {
      morning: 'Es ist Morgen, Zeit für mein Briefing.',
      midday: 'Mittags-Check-in.',
      evening: 'Abend-Reflexion.',
      sleep: 'Schlafenszeit-Erinnerung.',
      inactivity: 'Ich war eine Weile nicht da.'
    };

    var messages = [{ role: 'user', content: triggerMessages[eventType] || 'Check-in.' }];

    doStreamRequest(apiKey, model, systemPrompt, messages, onChunk, onDone, onError);
  }

  function doStreamRequest(apiKey, model, systemPrompt, messages, onChunk, onDone, onError) {
    var abortController = new AbortController();

    fetch(API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': API_VERSION,
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: model,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: messages,
        stream: true
      }),
      signal: abortController.signal
    }).then(function(response) {
      if (!response.ok) {
        return response.json().then(function(err) {
          var errorMsg = 'API-Fehler: ';
          if (response.status === 401) {
            errorMsg += 'Ungültiger API-Key. Bitte überprüfe deinen Key in den Einstellungen.';
          } else if (response.status === 429) {
            errorMsg += 'Rate-Limit erreicht. Bitte warte einen Moment.';
          } else if (response.status === 529) {
            errorMsg += 'API ist überlastet. Bitte versuche es später erneut.';
          } else {
            errorMsg += (err.error && err.error.message) || ('HTTP ' + response.status);
          }
          throw new Error(errorMsg);
        });
      }

      var reader = response.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      var fullText = '';

      function processStream() {
        reader.read().then(function(result) {
          if (result.done) {
            if (onDone) onDone(fullText);
            return;
          }

          buffer += decoder.decode(result.value, { stream: true });

          // Parse SSE events
          var lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer

          for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (line.startsWith('data: ')) {
              var jsonStr = line.slice(6);
              if (jsonStr === '[DONE]') continue;
              try {
                var event = JSON.parse(jsonStr);
                if (event.type === 'content_block_delta' && event.delta && event.delta.type === 'text_delta') {
                  fullText += event.delta.text;
                  if (onChunk) onChunk(fullText);
                }
              } catch (e) {
                // Ignore parse errors for incomplete JSON
              }
            }
          }

          processStream();
        }).catch(function(err) {
          if (err.name !== 'AbortError') {
            if (onError) onError(err);
          }
        });
      }

      processStream();
    }).catch(function(err) {
      if (err.name !== 'AbortError') {
        if (onError) onError(err);
      }
    });

    return abortController;
  }

  // --- Validate API Key ---

  function validateApiKey(key) {
    return fetch(API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': API_VERSION,
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Hi' }]
      })
    }).then(function(response) {
      return response.ok;
    }).catch(function() {
      return false;
    });
  }

  // --- Generate Rolling Summary ---

  function generateSummary(onDone) {
    var apiKey = KaiStorage.getApiKey();
    if (!apiKey) return;

    var recentMessages = KaiStorage.getRecentMessages(10);
    if (recentMessages.length < 4) return; // Not enough conversation to summarize

    var conversationText = recentMessages.map(function(m) {
      return (m.role === 'user' ? 'Nutzer' : 'Kai') + ': ' + m.content;
    }).join('\n');

    var model = KaiStorage.getModel();

    fetch(API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': API_VERSION,
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: model,
        max_tokens: 200,
        system: 'Fasse das folgende Gespräch in 2-3 kurzen Sätzen zusammen. Erwähne die wichtigsten Themen und Entscheidungen. Antworte nur mit der Zusammenfassung, nichts anderes.',
        messages: [{ role: 'user', content: conversationText }]
      })
    }).then(function(response) {
      if (!response.ok) throw new Error('Summary request failed');
      return response.json();
    }).then(function(data) {
      if (data.content && data.content[0] && data.content[0].text) {
        var summary = data.content[0].text;
        KaiStorage.setContext({ rollingSummary: summary });
        if (onDone) onDone(summary);
      }
    }).catch(function(err) {
      console.warn('Summary generation failed:', err);
    });
  }

  // --- Public API ---

  window.KaiAPI = {
    buildSystemPrompt: buildSystemPrompt,
    buildProactivePrompt: buildProactivePrompt,
    sendMessage: sendMessage,
    sendProactiveMessage: sendProactiveMessage,
    validateApiKey: validateApiKey,
    generateSummary: generateSummary
  };
})();
