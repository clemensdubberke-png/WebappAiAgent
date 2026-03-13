// proactive.js — Proactive engine for Kai PWA
// Global: window.KaiProactive

(function() {
  'use strict';

  var intervalId = null;
  var CHECK_INTERVAL = 60000; // 1 minute

  // --- Start / Stop ---

  function start() {
    if (intervalId) return;
    checkSchedule(); // Check immediately on start
    intervalId = setInterval(checkSchedule, CHECK_INTERVAL);
  }

  function stop() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  // --- Schedule Check ---

  function checkSchedule() {
    if (!KaiStorage.isOnboarded()) return;

    var profile = KaiStorage.getProfile();
    var settings = KaiStorage.getSettings();
    var context = KaiStorage.getContext();
    var now = new Date();
    var currentMinutes = now.getHours() * 60 + now.getMinutes();

    var wakeMinutes = timeToMinutes(profile.wakeTime || '07:30');
    var sleepMinutes = timeToMinutes(profile.sleepTime || '23:00');

    // Only trigger during waking hours
    if (currentMinutes < wakeMinutes || currentMinutes > sleepMinutes) return;

    var todayKey = KaiStorage.getTodayKey();
    var lastTriggered = context.lastTriggered || {};

    // Check each scheduled event
    var events = [
      { type: 'morning', time: profile.wakeTime || '07:30', enabled: settings.notifications.morning !== false },
      { type: 'midday', time: settings.middayTime || '12:30', enabled: settings.notifications.midday !== false },
      { type: 'evening', time: settings.eveningTime || '20:00', enabled: settings.notifications.evening !== false },
      { type: 'sleep', time: profile.sleepTime || '23:00', enabled: settings.notifications.sleep !== false }
    ];

    for (var i = 0; i < events.length; i++) {
      var event = events[i];
      if (!event.enabled) continue;

      var eventMinutes = timeToMinutes(event.time);
      var diff = currentMinutes - eventMinutes;

      // Trigger within a 5-minute window after the scheduled time
      if (diff >= 0 && diff <= 5) {
        // Check if already triggered today
        var lastTrigger = lastTriggered[event.type];
        if (lastTrigger && lastTrigger.startsWith(todayKey)) continue;

        triggerEvent(event.type);
        break; // Only trigger one event per check
      }
    }

    // Inactivity check
    var inactivityHours = settings.inactivityHours || 6;
    if (context.lastActivity) {
      var lastActive = new Date(context.lastActivity);
      var hoursSince = (now - lastActive) / (1000 * 60 * 60);
      if (hoursSince >= inactivityHours) {
        // Check if we already sent an inactivity nudge today
        var lastInactivity = lastTriggered.inactivity;
        if (!lastInactivity || !lastInactivity.startsWith(todayKey)) {
          triggerEvent('inactivity');
        }
      }
    }
  }

  // --- Trigger Event ---

  function triggerEvent(eventType) {
    var context = KaiStorage.getContext();
    var todayKey = KaiStorage.getTodayKey();
    var now = new Date();

    // Mark as triggered
    var lastTriggered = context.lastTriggered || {};
    lastTriggered[eventType] = todayKey + 'T' + now.toTimeString().slice(0, 5);
    KaiStorage.setContext({ lastTriggered: lastTriggered });

    // Switch to chat tab if app is visible
    if (document.visibilityState === 'visible' && KaiUI.getCurrentTab() === 'chat') {
      // Stream directly into chat
      streamProactiveMessage(eventType);
    } else {
      // Generate message and show notification
      generateAndNotify(eventType);
    }
  }

  function streamProactiveMessage(eventType) {
    var bubble = KaiUI.createProactiveStreamingBubble();

    KaiAPI.sendProactiveMessage(eventType,
      function onChunk(text) {
        KaiUI.updateStreamingBubble(bubble, text);
      },
      function onDone(fullText) {
        KaiStorage.addMessage('assistant', fullText, true);
        // Update today tab if visible
        if (KaiUI.getCurrentTab() === 'today') {
          KaiUI.renderTodayTab();
        }
      },
      function onError(err) {
        console.warn('Proactive message failed:', err);
        KaiUI.updateStreamingBubble(bubble, '_Proaktive Nachricht konnte nicht geladen werden._');
      }
    );
  }

  function generateAndNotify(eventType) {
    var fullText = '';

    KaiAPI.sendProactiveMessage(eventType,
      function onChunk(text) {
        fullText = text;
      },
      function onDone(text) {
        fullText = text || fullText;
        KaiStorage.addMessage('assistant', fullText, true);

        // Send browser notification
        var titles = {
          morning: '🌅 Guten Morgen!',
          midday: '☀️ Mittags-Check-in',
          evening: '🌙 Abend-Reflexion',
          sleep: '😴 Schlafenszeit',
          inactivity: '👋 Kai vermisst dich'
        };

        sendNotification(
          titles[eventType] || 'Kai',
          fullText.substring(0, 100) + (fullText.length > 100 ? '...' : '')
        );

        // Also show in-app toast if app is visible
        if (document.visibilityState === 'visible') {
          KaiUI.showToast(titles[eventType] + ' — Neue Nachricht im Chat');
          KaiUI.loadChatHistory(); // Reload to show the new message
        }
      },
      function onError(err) {
        console.warn('Proactive notification failed:', err);
      }
    );
  }

  // --- Notifications ---

  function requestNotificationPermission() {
    if (!('Notification' in window)) {
      return Promise.resolve('denied');
    }
    if (Notification.permission === 'granted') {
      return Promise.resolve('granted');
    }
    return Notification.requestPermission();
  }

  function sendNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      // Fallback: in-app toast
      KaiUI.showToast(title + ': ' + body);
      return;
    }

    try {
      var notification = new Notification(title, {
        body: body,
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-192.png',
        tag: 'kai-proactive',
        renotify: true,
        requireInteraction: false
      });

      notification.onclick = function() {
        window.focus();
        KaiUI.showTab('chat');
        KaiUI.loadChatHistory();
        notification.close();
      };
    } catch (e) {
      // Fallback for environments where Notification constructor fails
      KaiUI.showToast(title + ': ' + body);
    }
  }

  // --- Next Scheduled Event ---

  function getNextScheduledEvent() {
    var profile = KaiStorage.getProfile();
    var settings = KaiStorage.getSettings();
    var context = KaiStorage.getContext();
    var now = new Date();
    var currentMinutes = now.getHours() * 60 + now.getMinutes();
    var todayKey = KaiStorage.getTodayKey();
    var lastTriggered = context.lastTriggered || {};

    var events = [
      { type: 'morning', time: profile.wakeTime || '07:30', enabled: settings.notifications.morning !== false },
      { type: 'midday', time: settings.middayTime || '12:30', enabled: settings.notifications.midday !== false },
      { type: 'evening', time: settings.eveningTime || '20:00', enabled: settings.notifications.evening !== false },
      { type: 'sleep', time: profile.sleepTime || '23:00', enabled: settings.notifications.sleep !== false }
    ];

    for (var i = 0; i < events.length; i++) {
      var event = events[i];
      if (!event.enabled) continue;

      var eventMinutes = timeToMinutes(event.time);
      if (eventMinutes <= currentMinutes) continue; // Already passed

      // Check if already triggered today
      var lastTrigger = lastTriggered[event.type];
      if (lastTrigger && lastTrigger.startsWith(todayKey)) continue;

      return { type: event.type, time: event.time };
    }

    // All events for today done — return tomorrow's morning
    return { type: 'morning', time: profile.wakeTime || '07:30' };
  }

  // --- Activity Tracking ---

  function updateLastActivity() {
    var context = KaiStorage.getContext();
    var todayKey = KaiStorage.getTodayKey();

    KaiStorage.setContext({ lastActivity: new Date().toISOString() });

    // Update interaction streak
    var lastDate = context.lastInteractionDate;
    if (lastDate !== todayKey) {
      var yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      var yesterdayKey = yesterday.getFullYear() + '-' +
        String(yesterday.getMonth() + 1).padStart(2, '0') + '-' +
        String(yesterday.getDate()).padStart(2, '0');

      var streak = context.interactionStreak || 0;
      if (lastDate === yesterdayKey) {
        streak++;
      } else if (lastDate !== todayKey) {
        streak = 1; // Reset streak
      }

      KaiStorage.setContext({
        interactionStreak: streak,
        lastInteractionDate: todayKey
      });
    }
  }

  // --- Helpers ---

  function timeToMinutes(timeStr) {
    var parts = (timeStr || '00:00').split(':');
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  }

  // --- Public API ---

  window.KaiProactive = {
    start: start,
    stop: stop,
    checkSchedule: checkSchedule,
    triggerEvent: triggerEvent,
    requestNotificationPermission: requestNotificationPermission,
    sendNotification: sendNotification,
    getNextScheduledEvent: getNextScheduledEvent,
    updateLastActivity: updateLastActivity
  };
})();
