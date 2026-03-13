// app.js — Main orchestrator for Kai PWA
// Global: window.KaiApp

(function() {
  'use strict';

  var onboardingStep = 0;
  var totalSteps = 6;
  var apiKeyValidated = false;
  var isSending = false;

  // --- Initialization ---

  function init() {
    if (KaiStorage.isOnboarded()) {
      showApp();
    } else {
      showOnboarding();
    }

    registerServiceWorker();
  }

  // --- Show App ---

  function showApp() {
    document.getElementById('onboarding').classList.remove('active');
    document.getElementById('app').classList.add('active');
    document.getElementById('bottom-nav').classList.add('active');

    KaiUI.loadChatHistory();
    showEmptyStateIfNeeded();
    bindChatEvents();
    KaiProactive.start();
    KaiProactive.updateLastActivity();

    // Auto-summarize if enough messages
    var messages = KaiStorage.getMessages();
    if (messages.length >= 10) {
      var context = KaiStorage.getContext();
      if (!context.rollingSummary) {
        KaiAPI.generateSummary();
      }
    }
  }

  // --- Chat Events ---

  function bindChatEvents() {
    var input = document.getElementById('chat-input');
    var sendBtn = document.getElementById('chat-send');

    if (!input || !sendBtn) return;

    sendBtn.addEventListener('click', function() {
      sendUserMessage();
    });

    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendUserMessage();
      }
    });

    // Auto-resize textarea
    input.addEventListener('input', function() {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 100) + 'px';
    });
  }

  function sendUserMessage() {
    if (isSending) return;

    var input = document.getElementById('chat-input');
    var text = input.value.trim();
    if (!text) return;

    // Clear input
    input.value = '';
    input.style.height = 'auto';

    // Track activity
    KaiProactive.updateLastActivity();

    // Show user message
    KaiUI.appendMessage('user', text, false);
    KaiStorage.addMessage('user', text, false);

    // Start streaming response
    isSending = true;
    var sendBtn = document.getElementById('chat-send');
    sendBtn.disabled = true;

    var bubble = KaiUI.createStreamingBubble();

    KaiAPI.sendMessage(text,
      function onChunk(fullText) {
        KaiUI.updateStreamingBubble(bubble, fullText);
      },
      function onDone(fullText) {
        isSending = false;
        sendBtn.disabled = false;

        // Remove streaming class
        if (bubble) bubble.classList.remove('streaming');

        // Save assistant message
        KaiStorage.addMessage('assistant', fullText, false);

        // Maybe generate summary after enough messages
        var messages = KaiStorage.getMessages();
        if (messages.length % 10 === 0) {
          KaiAPI.generateSummary();
        }
      },
      function onError(err) {
        isSending = false;
        sendBtn.disabled = false;

        if (bubble) {
          bubble.classList.remove('streaming');
          KaiUI.updateStreamingBubble(bubble, '_Fehler: ' + err.message + '_');
        }
      }
    );
  }

  function showEmptyStateIfNeeded() {
    var container = document.getElementById('chat-messages');
    var messages = KaiStorage.getMessages();
    if (messages.length === 0 && container) {
      var profile = KaiStorage.getProfile();
      container.innerHTML =
        '<div class="chat-empty">' +
        '<div class="empty-icon">✨</div>' +
        '<p>Hallo ' + KaiUI.escapeHtml(profile.name || '') + '!<br>Schreib mir eine Nachricht oder warte auf mein nächstes Check-in.</p>' +
        '</div>';
    }
  }

  // --- Onboarding ---

  function showOnboarding() {
    document.getElementById('app').classList.remove('active');
    document.getElementById('bottom-nav').classList.remove('active');
    document.getElementById('onboarding').classList.add('active');

    onboardingStep = 0;
    renderOnboardingStep();
    setupEmojiPicker();
    setupTimezoneDisplay();
  }

  function renderOnboardingStep() {
    var steps = document.querySelectorAll('.onboarding-step');
    steps.forEach(function(step, i) {
      step.classList.toggle('active', i === onboardingStep);
    });

    // Update dots in all steps
    var dotContainers = document.querySelectorAll('.step-dots');
    dotContainers.forEach(function(container) {
      var html = '';
      for (var i = 0; i < totalSteps; i++) {
        var cls = 'step-dot';
        if (i === onboardingStep) cls += ' active';
        else if (i < onboardingStep) cls += ' done';
        html += '<div class="' + cls + '"></div>';
      }
      container.innerHTML = html;
    });
  }

  function setupEmojiPicker() {
    var grid = document.getElementById('onboarding-emoji-grid');
    if (!grid) return;

    var emojis = ['\u{1F60A}', '\u{1F60E}', '\u{1F913}', '\u{1F98A}', '\u{1F431}', '\u{1F31F}', '\u{1F680}', '\u{1F4AA}', '\u{1F3AF}', '\u{1F9E0}', '\u{1F308}', '\u{1F525}', '\u{1F49C}', '\u{1F981}', '\u{1F43C}', '\u{1F338}'];
    var html = '';
    emojis.forEach(function(e, i) {
      html += '<button type="button" class="emoji-btn' + (i === 0 ? ' selected' : '') + '" data-emoji="' + e + '">' + e + '</button>';
    });
    grid.innerHTML = html;

    grid.addEventListener('click', function(ev) {
      var btn = ev.target.closest('.emoji-btn');
      if (!btn) return;
      grid.querySelectorAll('.emoji-btn').forEach(function(b) { b.classList.remove('selected'); });
      btn.classList.add('selected');
    });
  }

  function setupTimezoneDisplay() {
    var el = document.getElementById('onboarding-tz');
    if (el) {
      el.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
    }
  }

  function onboardingNext() {
    // Validate current step
    if (!validateCurrentStep()) return;

    // Save current step data
    saveCurrentStepData();

    if (onboardingStep < totalSteps - 1) {
      onboardingStep++;
      renderOnboardingStep();
    }
  }

  function onboardingBack() {
    if (onboardingStep > 0) {
      onboardingStep--;
      renderOnboardingStep();
    }
  }

  function validateCurrentStep() {
    switch (onboardingStep) {
      case 1: // API Key
        if (!apiKeyValidated) {
          var el = document.getElementById('apikey-validation');
          if (el) {
            el.className = 'validation-msg error';
            el.textContent = 'Bitte überprüfe zuerst deinen API-Key.';
          }
          return false;
        }
        return true;

      case 2: // Profile
        var name = document.getElementById('onboarding-name');
        if (!name || !name.value.trim()) {
          name.focus();
          return false;
        }
        return true;

      default:
        return true;
    }
  }

  function saveCurrentStepData() {
    switch (onboardingStep) {
      case 1: // API Key saved during validation
        break;

      case 2: // Profile
        var profile = KaiStorage.getProfile();
        profile.name = document.getElementById('onboarding-name').value.trim();
        var selectedEmoji = document.querySelector('#onboarding-emoji-grid .emoji-btn.selected');
        if (selectedEmoji) profile.emoji = selectedEmoji.dataset.emoji;
        KaiStorage.setProfile(profile);
        break;

      case 3: // Schedule
        var profile2 = KaiStorage.getProfile();
        profile2.wakeTime = document.getElementById('onboarding-wake').value || '07:30';
        profile2.sleepTime = document.getElementById('onboarding-sleep').value || '23:00';
        profile2.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
        KaiStorage.setProfile(profile2);
        break;

      case 4: // Goals
        var profile3 = KaiStorage.getProfile();
        var goals = [];
        document.querySelectorAll('.onboarding-goal').forEach(function(input) {
          var val = input.value.trim();
          if (val) goals.push(val);
        });
        profile3.goals = goals;
        KaiStorage.setProfile(profile3);
        break;
    }
  }

  function validateOnboardingKey() {
    var input = document.getElementById('onboarding-apikey');
    var validation = document.getElementById('apikey-validation');
    var btn = document.getElementById('onboarding-validate-btn');
    var key = input.value.trim();

    if (!key) {
      validation.className = 'validation-msg error';
      validation.textContent = 'Bitte gib einen API-Key ein.';
      return;
    }

    btn.disabled = true;
    validation.className = 'validation-msg';
    validation.innerHTML = 'Überprüfe... <span class="spinner"></span>';

    KaiAPI.validateApiKey(key).then(function(isValid) {
      btn.disabled = false;
      if (isValid) {
        apiKeyValidated = true;
        KaiStorage.setApiKey(key);
        validation.className = 'validation-msg success';
        validation.textContent = '✓ API-Key ist gültig!';
      } else {
        apiKeyValidated = false;
        validation.className = 'validation-msg error';
        validation.textContent = 'Ungültiger API-Key. Bitte überprüfe ihn.';
      }
    });
  }

  function requestNotifications() {
    var validation = document.getElementById('notif-validation');
    KaiProactive.requestNotificationPermission().then(function(permission) {
      if (permission === 'granted') {
        validation.className = 'validation-msg success';
        validation.textContent = '✓ Benachrichtigungen aktiviert!';
      } else {
        validation.className = 'validation-msg';
        validation.textContent = 'Du kannst dies später in den Einstellungen ändern.';
      }
    });
  }

  function completeOnboarding() {
    // Save any remaining data from last step
    saveCurrentStepData();

    // Ensure minimum requirements
    if (!KaiStorage.getApiKey()) {
      KaiUI.showToast('Bitte richte zuerst deinen API-Key ein.');
      onboardingStep = 1;
      renderOnboardingStep();
      return;
    }

    var profile = KaiStorage.getProfile();
    if (!profile.name) {
      KaiUI.showToast('Bitte gib deinen Namen ein.');
      onboardingStep = 2;
      renderOnboardingStep();
      return;
    }

    // Initialize context
    KaiStorage.setContext({
      lastActivity: new Date().toISOString(),
      interactionStreak: 1,
      lastInteractionDate: KaiStorage.getTodayKey()
    });

    showApp();
  }

  // --- Service Worker ---

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(function(reg) {
        // Check for updates
        reg.addEventListener('updatefound', function() {
          var newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', function() {
              if (newWorker.state === 'activated') {
                KaiUI.showToast('App aktualisiert! Seite wird neu geladen...');
                setTimeout(function() { location.reload(); }, 1500);
              }
            });
          }
        });
      }).catch(function(err) {
        console.warn('SW registration failed:', err);
      });
    }
  }

  // --- Visual Viewport (mobile keyboard) ---

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function() {
      KaiUI.scrollToBottom();
    });
  }

  // --- DOM Ready ---

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // --- Public API ---

  window.KaiApp = {
    init: init,
    onboardingNext: onboardingNext,
    onboardingBack: onboardingBack,
    validateOnboardingKey: validateOnboardingKey,
    requestNotifications: requestNotifications,
    completeOnboarding: completeOnboarding
  };
})();
