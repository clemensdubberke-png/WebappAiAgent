// storage.js — localStorage abstraction for Kai PWA
// Global: window.KaiStorage

(function() {
  'use strict';

  const PREFIX = 'kai_';

  function get(key) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.warn('KaiStorage.get error:', key, e);
      return null;
    }
  }

  function set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      console.warn('KaiStorage.set error:', key, e);
    }
  }

  function remove(key) {
    localStorage.removeItem(PREFIX + key);
  }

  // --- Profile ---

  function getProfile() {
    return get('profile') || {
      name: '',
      emoji: '😊',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin',
      wakeTime: '07:30',
      sleepTime: '23:00',
      goals: []
    };
  }

  function setProfile(obj) {
    set('profile', obj);
  }

  // --- API Key ---

  function getApiKey() {
    return get('apiKey') || null;
  }

  function setApiKey(key) {
    set('apiKey', key);
  }

  // --- Model ---

  function getModel() {
    return get('model') || 'claude-sonnet-4-20250514';
  }

  function setModel(model) {
    set('model', model);
  }

  // --- Messages ---

  function getMessages() {
    return get('messages') || [];
  }

  function addMessage(role, content, isProactive) {
    const messages = getMessages();
    messages.push({
      role: role,
      content: content,
      timestamp: new Date().toISOString(),
      isProactive: !!isProactive
    });
    // Keep only last 50
    if (messages.length > 50) {
      messages.splice(0, messages.length - 50);
    }
    set('messages', messages);
  }

  function getRecentMessages(n) {
    const messages = getMessages();
    return messages.slice(-(n || 10));
  }

  function clearMessages() {
    set('messages', []);
  }

  // --- Habits ---

  function getHabits() {
    return get('habits') || [];
  }

  function setHabits(habits) {
    // Max 5 habits
    set('habits', habits.slice(0, 5));
  }

  function addHabit(name) {
    const habits = getHabits();
    if (habits.length >= 5) return null;
    const habit = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: name,
      history: {},
      createdAt: new Date().toISOString()
    };
    habits.push(habit);
    setHabits(habits);
    return habit;
  }

  function removeHabit(habitId) {
    const habits = getHabits().filter(h => h.id !== habitId);
    setHabits(habits);
  }

  function toggleHabit(habitId) {
    const habits = getHabits();
    const today = getTodayKey();
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;
    habit.history[today] = !habit.history[today];
    setHabits(habits);
    return habit.history[today];
  }

  function getTodayKey() {
    const now = new Date();
    return now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');
  }

  function getHabitStreak(habit) {
    if (!habit || !habit.history) return 0;
    let streak = 0;
    const date = new Date();
    // Check today first
    const todayKey = getTodayKey();
    if (!habit.history[todayKey]) {
      // If today not done, check from yesterday
      date.setDate(date.getDate() - 1);
    }
    for (let i = 0; i < 365; i++) {
      const key = date.getFullYear() + '-' +
        String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0');
      if (habit.history[key]) {
        streak++;
        date.setDate(date.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  function getHabitLast7Days(habit) {
    if (!habit || !habit.history) return [];
    const days = [];
    const date = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(date);
      d.setDate(d.getDate() - i);
      const key = d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
      days.push({
        date: key,
        done: !!habit.history[key],
        dayName: d.toLocaleDateString('de-DE', { weekday: 'short' })
      });
    }
    return days;
  }

  // --- Context (rolling summary, topics, triggers) ---

  function getContext() {
    return get('context') || {
      rollingSummary: '',
      todayTopics: [],
      lastTriggered: {},
      lastActivity: null,
      interactionStreak: 0,
      lastInteractionDate: null
    };
  }

  function setContext(partial) {
    const current = getContext();
    set('context', Object.assign(current, partial));
  }

  // --- Settings ---

  function getSettings() {
    return get('settings') || {
      notifications: {
        morning: true,
        midday: true,
        evening: true,
        sleep: true
      },
      middayTime: '12:30',
      eveningTime: '20:00',
      inactivityHours: 6
    };
  }

  function setSettings(partial) {
    const current = getSettings();
    set('settings', Object.assign(current, partial));
  }

  // --- Onboarding ---

  function isOnboarded() {
    const profile = getProfile();
    return !!(profile.name && getApiKey());
  }

  // --- Export / Delete ---

  function exportAll() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(PREFIX)) {
        try {
          data[key] = JSON.parse(localStorage.getItem(key));
        } catch (e) {
          data[key] = localStorage.getItem(key);
        }
      }
    }
    return JSON.stringify(data, null, 2);
  }

  function deleteAll() {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  }

  // --- Public API ---

  window.KaiStorage = {
    get: get,
    set: set,
    remove: remove,
    getProfile: getProfile,
    setProfile: setProfile,
    getApiKey: getApiKey,
    setApiKey: setApiKey,
    getModel: getModel,
    setModel: setModel,
    getMessages: getMessages,
    addMessage: addMessage,
    getRecentMessages: getRecentMessages,
    clearMessages: clearMessages,
    getHabits: getHabits,
    setHabits: setHabits,
    addHabit: addHabit,
    removeHabit: removeHabit,
    toggleHabit: toggleHabit,
    getHabitStreak: getHabitStreak,
    getHabitLast7Days: getHabitLast7Days,
    getTodayKey: getTodayKey,
    getContext: getContext,
    setContext: setContext,
    getSettings: getSettings,
    setSettings: setSettings,
    isOnboarded: isOnboarded,
    exportAll: exportAll,
    deleteAll: deleteAll
  };
})();
