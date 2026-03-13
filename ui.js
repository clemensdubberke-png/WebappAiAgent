// ui.js — UI rendering helpers for Kai PWA
// Global: window.KaiUI

(function() {
  'use strict';

  let currentTab = 'chat';

  // --- Tab Routing ---

  function showTab(name) {
    currentTab = name;
    document.querySelectorAll('.tab-content').forEach(el => {
      el.classList.remove('active');
    });
    const tab = document.getElementById('tab-' + name);
    if (tab) tab.classList.add('active');

    document.querySelectorAll('#bottom-nav button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === name);
    });

    // Re-render dynamic tabs
    if (name === 'today') renderTodayTab();
    if (name === 'goals') renderGoalsTab();
    if (name === 'settings') renderSettings();
    if (name === 'chat') scrollToBottom();
  }

  function getCurrentTab() {
    return currentTab;
  }

  // --- Markdown Parsing ---

  function parseMarkdown(text) {
    if (!text) return '';
    let html = text
      // Escape HTML
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Code blocks (``` ... ```)
    html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, function(_, lang, code) {
      return '<pre><code>' + code.trim() + '</code></pre>';
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    // Unordered lists
    html = html.replace(/^[-*] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');

    // Ordered lists
    html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

    // Line breaks (double newline = paragraph, single = br)
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');

    // Wrap in paragraph
    html = '<p>' + html + '</p>';

    // Clean up empty paragraphs
    html = html.replace(/<p>\s*<\/p>/g, '');

    return html;
  }

  // --- Chat Rendering ---

  function appendMessage(role, content, isProactive) {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper msg-' + role;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    if (isProactive) {
      const icon = document.createElement('span');
      icon.className = 'proactive-icon';
      icon.textContent = '✨ ';
      bubble.appendChild(icon);
    }

    const contentEl = document.createElement('div');
    contentEl.className = 'msg-content';
    contentEl.innerHTML = parseMarkdown(content);
    bubble.appendChild(contentEl);

    const time = document.createElement('div');
    time.className = 'msg-time';
    time.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    bubble.appendChild(time);

    wrapper.appendChild(bubble);

    // Fade-in animation
    wrapper.style.opacity = '0';
    wrapper.style.transform = 'translateY(10px)';
    container.appendChild(wrapper);

    requestAnimationFrame(() => {
      wrapper.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      wrapper.style.opacity = '1';
      wrapper.style.transform = 'translateY(0)';
    });

    scrollToBottom();
  }

  function createStreamingBubble() {
    const container = document.getElementById('chat-messages');
    if (!container) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper msg-assistant';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    const contentEl = document.createElement('div');
    contentEl.className = 'msg-content streaming';
    bubble.appendChild(contentEl);

    const time = document.createElement('div');
    time.className = 'msg-time';
    time.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    bubble.appendChild(time);

    wrapper.appendChild(bubble);
    container.appendChild(wrapper);

    scrollToBottom();
    return contentEl;
  }

  function createProactiveStreamingBubble() {
    const container = document.getElementById('chat-messages');
    if (!container) return null;

    const wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper msg-assistant';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    const icon = document.createElement('span');
    icon.className = 'proactive-icon';
    icon.textContent = '✨ ';
    bubble.appendChild(icon);

    const contentEl = document.createElement('div');
    contentEl.className = 'msg-content streaming';
    bubble.appendChild(contentEl);

    const time = document.createElement('div');
    time.className = 'msg-time';
    time.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    bubble.appendChild(time);

    wrapper.appendChild(bubble);
    container.appendChild(wrapper);

    scrollToBottom();
    return contentEl;
  }

  function updateStreamingBubble(el, text) {
    if (!el) return;
    el.innerHTML = parseMarkdown(text);
    scrollToBottom();
  }

  function showTyping() {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    // Remove existing typing indicator
    hideTyping();

    const wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper msg-assistant';
    wrapper.id = 'typing-indicator';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble typing-bubble';
    bubble.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>';

    wrapper.appendChild(bubble);
    container.appendChild(wrapper);
    scrollToBottom();
  }

  function hideTyping() {
    const el = document.getElementById('typing-indicator');
    if (el) el.remove();
  }

  function scrollToBottom() {
    const container = document.getElementById('chat-messages');
    if (container) {
      requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
      });
    }
  }

  // --- Load Chat History ---

  function loadChatHistory() {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    container.innerHTML = '';

    const messages = KaiStorage.getMessages();
    messages.forEach(msg => {
      const wrapper = document.createElement('div');
      wrapper.className = 'msg-wrapper msg-' + msg.role;

      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble';

      if (msg.isProactive) {
        const icon = document.createElement('span');
        icon.className = 'proactive-icon';
        icon.textContent = '✨ ';
        bubble.appendChild(icon);
      }

      const contentEl = document.createElement('div');
      contentEl.className = 'msg-content';
      contentEl.innerHTML = parseMarkdown(msg.content);
      bubble.appendChild(contentEl);

      const time = document.createElement('div');
      time.className = 'msg-time';
      const date = new Date(msg.timestamp);
      time.textContent = date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      bubble.appendChild(time);

      wrapper.appendChild(bubble);
      container.appendChild(wrapper);
    });

    scrollToBottom();
  }

  // --- Today Tab ---

  function renderTodayTab() {
    const container = document.getElementById('today-content');
    if (!container) return;

    const profile = KaiStorage.getProfile();
    const habits = KaiStorage.getHabits();
    const context = KaiStorage.getContext();
    const todayKey = KaiStorage.getTodayKey();

    let html = '<div class="today-header">';
    html += '<h2>Hallo ' + escapeHtml(profile.name || 'du') + '! ' + (profile.emoji || '😊') + '</h2>';
    html += '<p class="today-date">' + new Date().toLocaleDateString('de-DE', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    }) + '</p>';
    html += '</div>';

    // Habits for today
    if (habits.length > 0) {
      html += '<div class="card"><h3>Heutige Habits</h3>';
      habits.forEach(habit => {
        const done = !!habit.history[todayKey];
        const streak = KaiStorage.getHabitStreak(habit);
        html += '<label class="habit-check" data-habit-id="' + habit.id + '">';
        html += '<input type="checkbox" ' + (done ? 'checked' : '') + '>';
        html += '<span class="habit-name">' + escapeHtml(habit.name) + '</span>';
        if (streak > 0) {
          html += '<span class="streak-badge">🔥 ' + streak + '</span>';
        }
        html += '</label>';
      });
      html += '</div>';
    }

    // Next scheduled event
    if (window.KaiProactive) {
      const next = KaiProactive.getNextScheduledEvent();
      if (next) {
        html += '<div class="card"><h3>Nächstes Check-in</h3>';
        html += '<p>' + getEventLabel(next.type) + ' um ' + next.time + '</p>';
        html += '</div>';
      }
    }

    // Goals
    const goals = profile.goals || [];
    if (goals.length > 0) {
      html += '<div class="card"><h3>Deine Ziele</h3>';
      goals.forEach(g => {
        html += '<p class="goal-item">🎯 ' + escapeHtml(g) + '</p>';
      });
      html += '</div>';
    }

    // Interaction streak
    if (context.interactionStreak > 1) {
      html += '<div class="card streak-card"><p>🔥 ' + context.interactionStreak + ' Tage Streak!</p></div>';
    }

    container.innerHTML = html;

    // Add habit toggle listeners
    container.querySelectorAll('.habit-check input').forEach(cb => {
      cb.addEventListener('change', function() {
        const habitId = this.closest('.habit-check').dataset.habitId;
        KaiStorage.toggleHabit(habitId);
        renderTodayTab();
      });
    });
  }

  // --- Goals Tab ---

  function renderGoalsTab() {
    const container = document.getElementById('goals-content');
    if (!container) return;

    const habits = KaiStorage.getHabits();

    let html = '<h2>Habits & Ziele</h2>';

    if (habits.length > 0) {
      habits.forEach(habit => {
        const streak = KaiStorage.getHabitStreak(habit);
        const last7 = KaiStorage.getHabitLast7Days(habit);

        html += '<div class="card habit-card">';
        html += '<div class="habit-header">';
        html += '<span class="habit-title">' + escapeHtml(habit.name) + '</span>';
        html += '<button class="btn-icon delete-habit" data-habit-id="' + habit.id + '" title="Löschen">✕</button>';
        html += '</div>';

        // Streak
        html += '<div class="habit-streak">Streak: ' + streak + ' Tag' + (streak !== 1 ? 'e' : '') + ' 🔥</div>';

        // Last 7 days visualization
        html += '<div class="habit-days">';
        last7.forEach(day => {
          html += '<div class="habit-day ' + (day.done ? 'done' : '') + '">';
          html += '<span class="day-label">' + day.dayName + '</span>';
          html += '<span class="day-dot"></span>';
          html += '</div>';
        });
        html += '</div>';

        html += '</div>';
      });
    }

    if (habits.length < 5) {
      html += '<div class="card add-habit-card">';
      html += '<input type="text" id="new-habit-input" placeholder="Neues Habit (z.B. Sport, Lesen...)" maxlength="50">';
      html += '<button id="add-habit-btn" class="btn-primary">Hinzufügen</button>';
      html += '</div>';
    } else {
      html += '<p class="text-secondary">Maximum von 5 Habits erreicht.</p>';
    }

    container.innerHTML = html;

    // Event listeners
    const addBtn = document.getElementById('add-habit-btn');
    const addInput = document.getElementById('new-habit-input');
    if (addBtn) {
      addBtn.addEventListener('click', function() {
        const name = addInput.value.trim();
        if (name) {
          KaiStorage.addHabit(name);
          renderGoalsTab();
        }
      });
    }
    if (addInput) {
      addInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          const name = this.value.trim();
          if (name) {
            KaiStorage.addHabit(name);
            renderGoalsTab();
          }
        }
      });
    }

    container.querySelectorAll('.delete-habit').forEach(btn => {
      btn.addEventListener('click', function() {
        if (confirm('Habit wirklich löschen?')) {
          KaiStorage.removeHabit(this.dataset.habitId);
          renderGoalsTab();
        }
      });
    });
  }

  // --- Settings Tab ---

  function renderSettings() {
    const container = document.getElementById('settings-content');
    if (!container) return;

    const profile = KaiStorage.getProfile();
    const settings = KaiStorage.getSettings();
    const model = KaiStorage.getModel();
    const apiKey = KaiStorage.getApiKey();

    let html = '<h2>Einstellungen</h2>';

    // Profile
    html += '<div class="card">';
    html += '<h3>Profil</h3>';
    html += '<div class="form-group">';
    html += '<label>Name</label>';
    html += '<input type="text" id="settings-name" value="' + escapeHtml(profile.name) + '">';
    html += '</div>';
    html += '<div class="form-group">';
    html += '<label>Avatar</label>';
    html += '<div class="emoji-grid" id="settings-emoji-grid">';
    var emojis = ['😊', '😎', '🤓', '🦊', '🐱', '🌟', '🚀', '💪', '🎯', '🧠', '🌈', '🔥', '💜', '🦁', '🐼', '🌸'];
    emojis.forEach(function(e) {
      html += '<button class="emoji-btn ' + (profile.emoji === e ? 'selected' : '') + '" data-emoji="' + e + '">' + e + '</button>';
    });
    html += '</div>';
    html += '</div>';
    html += '</div>';

    // Times
    html += '<div class="card">';
    html += '<h3>Zeiten</h3>';
    html += '<div class="form-group">';
    html += '<label>Weckzeit</label>';
    html += '<input type="time" id="settings-wake" value="' + profile.wakeTime + '">';
    html += '</div>';
    html += '<div class="form-group">';
    html += '<label>Mittags-Check-in</label>';
    html += '<input type="time" id="settings-midday" value="' + (settings.middayTime || '12:30') + '">';
    html += '</div>';
    html += '<div class="form-group">';
    html += '<label>Abend-Reflexion</label>';
    html += '<input type="time" id="settings-evening" value="' + (settings.eveningTime || '20:00') + '">';
    html += '</div>';
    html += '<div class="form-group">';
    html += '<label>Schlafenszeit</label>';
    html += '<input type="time" id="settings-sleep" value="' + profile.sleepTime + '">';
    html += '</div>';
    html += '</div>';

    // Notifications
    html += '<div class="card">';
    html += '<h3>Benachrichtigungen</h3>';
    var notifSlots = [
      { key: 'morning', label: 'Morgen-Briefing' },
      { key: 'midday', label: 'Mittags-Check-in' },
      { key: 'evening', label: 'Abend-Reflexion' },
      { key: 'sleep', label: 'Schlafens-Erinnerung' }
    ];
    notifSlots.forEach(function(slot) {
      var checked = settings.notifications[slot.key] !== false;
      html += '<label class="toggle-row">';
      html += '<span>' + slot.label + '</span>';
      html += '<input type="checkbox" class="notif-toggle" data-slot="' + slot.key + '" ' + (checked ? 'checked' : '') + '>';
      html += '<span class="toggle-slider"></span>';
      html += '</label>';
    });
    html += '</div>';

    // API Key
    html += '<div class="card">';
    html += '<h3>API-Key</h3>';
    html += '<div class="form-group">';
    html += '<input type="password" id="settings-apikey" value="' + (apiKey || '') + '">';
    html += '<button id="toggle-apikey" class="btn-text">Anzeigen</button>';
    html += '</div>';
    html += '</div>';

    // Model
    html += '<div class="card">';
    html += '<h3>KI-Modell</h3>';
    html += '<div class="form-group">';
    html += '<select id="settings-model">';
    html += '<option value="claude-sonnet-4-20250514"' + (model === 'claude-sonnet-4-20250514' ? ' selected' : '') + '>Claude Sonnet 4 (empfohlen)</option>';
    html += '<option value="claude-haiku-4-5-20251001"' + (model === 'claude-haiku-4-5-20251001' ? ' selected' : '') + '>Claude Haiku 4.5 (schneller)</option>';
    html += '</select>';
    html += '</div>';
    html += '</div>';

    // Goals
    html += '<div class="card">';
    html += '<h3>Ziele</h3>';
    var goals = profile.goals || [];
    for (var i = 0; i < 3; i++) {
      html += '<div class="form-group">';
      html += '<input type="text" class="settings-goal" data-index="' + i + '" placeholder="Ziel ' + (i + 1) + '" value="' + escapeHtml(goals[i] || '') + '" maxlength="100">';
      html += '</div>';
    }
    html += '</div>';

    // Data management
    html += '<div class="card">';
    html += '<h3>Daten</h3>';
    html += '<button id="export-data" class="btn-secondary">Daten exportieren (JSON)</button>';
    html += '<button id="delete-data" class="btn-danger">Alle Daten löschen</button>';
    html += '</div>';

    html += '<div class="settings-save">';
    html += '<button id="save-settings" class="btn-primary">Speichern</button>';
    html += '</div>';

    container.innerHTML = html;

    // Event listeners
    bindSettingsEvents();
  }

  function bindSettingsEvents() {
    // Toggle API key visibility
    var toggleBtn = document.getElementById('toggle-apikey');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function() {
        var input = document.getElementById('settings-apikey');
        if (input.type === 'password') {
          input.type = 'text';
          this.textContent = 'Verbergen';
        } else {
          input.type = 'password';
          this.textContent = 'Anzeigen';
        }
      });
    }

    // Emoji picker
    document.querySelectorAll('#settings-emoji-grid .emoji-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        document.querySelectorAll('#settings-emoji-grid .emoji-btn').forEach(function(b) { b.classList.remove('selected'); });
        this.classList.add('selected');
      });
    });

    // Save
    var saveBtn = document.getElementById('save-settings');
    if (saveBtn) {
      saveBtn.addEventListener('click', saveSettings);
    }

    // Export
    var exportBtn = document.getElementById('export-data');
    if (exportBtn) {
      exportBtn.addEventListener('click', function() {
        var data = KaiStorage.exportAll();
        var blob = new Blob([data], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'kai-backup-' + KaiStorage.getTodayKey() + '.json';
        a.click();
        URL.revokeObjectURL(url);
        showToast('Daten exportiert!');
      });
    }

    // Delete all
    var deleteBtn = document.getElementById('delete-data');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function() {
        if (confirm('Wirklich ALLE Daten löschen? Dies kann nicht rückgängig gemacht werden.')) {
          KaiStorage.deleteAll();
          location.reload();
        }
      });
    }
  }

  function saveSettings() {
    var profile = KaiStorage.getProfile();
    profile.name = document.getElementById('settings-name').value.trim() || profile.name;
    profile.wakeTime = document.getElementById('settings-wake').value || profile.wakeTime;
    profile.sleepTime = document.getElementById('settings-sleep').value || profile.sleepTime;

    // Emoji
    var selectedEmoji = document.querySelector('#settings-emoji-grid .emoji-btn.selected');
    if (selectedEmoji) profile.emoji = selectedEmoji.dataset.emoji;

    // Goals
    var goals = [];
    document.querySelectorAll('.settings-goal').forEach(function(input) {
      var val = input.value.trim();
      if (val) goals.push(val);
    });
    profile.goals = goals;

    KaiStorage.setProfile(profile);

    // API Key
    var apiKey = document.getElementById('settings-apikey').value.trim();
    if (apiKey) KaiStorage.setApiKey(apiKey);

    // Model
    KaiStorage.setModel(document.getElementById('settings-model').value);

    // Settings
    var settings = KaiStorage.getSettings();
    settings.middayTime = document.getElementById('settings-midday').value || '12:30';
    settings.eveningTime = document.getElementById('settings-evening').value || '20:00';

    // Notification toggles
    document.querySelectorAll('.notif-toggle').forEach(function(toggle) {
      settings.notifications[toggle.dataset.slot] = toggle.checked;
    });

    KaiStorage.setSettings(settings);

    showToast('Einstellungen gespeichert!');
  }

  // --- Toast ---

  function showToast(msg) {
    // Remove existing toast
    var existing = document.querySelector('.toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    document.body.appendChild(toast);

    requestAnimationFrame(function() {
      toast.classList.add('show');
    });

    setTimeout(function() {
      toast.classList.remove('show');
      setTimeout(function() { toast.remove(); }, 300);
    }, 2500);
  }

  // --- Helpers ---

  function escapeHtml(text) {
    if (!text) return '';
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getEventLabel(type) {
    var labels = {
      morning: '🌅 Morgen-Briefing',
      midday: '☀️ Mittags-Check-in',
      evening: '🌙 Abend-Reflexion',
      sleep: '😴 Schlafens-Erinnerung'
    };
    return labels[type] || type;
  }

  // --- Public API ---

  window.KaiUI = {
    showTab: showTab,
    getCurrentTab: getCurrentTab,
    parseMarkdown: parseMarkdown,
    appendMessage: appendMessage,
    createStreamingBubble: createStreamingBubble,
    createProactiveStreamingBubble: createProactiveStreamingBubble,
    updateStreamingBubble: updateStreamingBubble,
    showTyping: showTyping,
    hideTyping: hideTyping,
    scrollToBottom: scrollToBottom,
    loadChatHistory: loadChatHistory,
    renderTodayTab: renderTodayTab,
    renderGoalsTab: renderGoalsTab,
    renderSettings: renderSettings,
    saveSettings: saveSettings,
    showToast: showToast,
    escapeHtml: escapeHtml,
    getEventLabel: getEventLabel
  };
})();
