/**
 * HabitFlow — Data Model / Schema, Constants, Factories & Validators
 *
 * Core Collections:
 *   1. habits[]   — Habit definitions (boolean | measurable | timer | quit)
 *   2. logs{}     — Map<YYYY-MM-DD, Map<habitId, LogEntry>>
 *   3. tasks[]    — One-time or recurring tasks with priority & subtasks
 *   4. settings{} — Theme, gamification, streak freezes, rest days, reminders
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;

  const SCHEMA_VERSION = 1;

  const HABIT_TYPES = [
    { value: 'boolean', label: 'Yes / No', desc: 'Simple daily check-off' },
    { value: 'measurable', label: 'Measurable', desc: 'Count or unit target' },
    { value: 'timer', label: 'Timer', desc: 'Duration / Pomodoro' },
    { value: 'quit', label: 'Quit / Avoid', desc: 'Track clean days' },
  ];

  const TIME_OF_DAY_GROUPS = [
    { value: 'morning', label: 'Morning', icon: '🌅', range: '5 AM – 12 PM' },
    { value: 'afternoon', label: 'Afternoon', icon: '☀️', range: '12 PM – 5 PM' },
    { value: 'evening', label: 'Evening', icon: '🌙', range: '5 PM – 11 PM' },
    { value: 'anytime', label: 'Anytime', icon: '✨', range: 'All day' },
  ];

  const DEFAULT_CATEGORIES = [
    { name: 'Health', color: '#10b981' },
    { name: 'Productivity', color: '#6366f1' },
    { name: 'Mindfulness', color: '#8b5cf6' },
    { name: 'Learning', color: '#f59e0b' },
    { name: 'Fitness', color: '#f43f5e' },
  ];

  const COLOR_SWATCHES = [
    '#6366f1', // Indigo
    '#8b5cf6', // Violet
    '#10b981', // Emerald
    '#14b8a6', // Teal
    '#0ea5e9', // Sky
    '#f59e0b', // Amber
    '#f97316', // Orange
    '#f43f5e', // Rose
    '#ec4899', // Pink
    '#64748b', // Slate
  ];

  const EMOJI_CHOICES = [
    '🧘', '💧', '💻', '📚', '🏋️', '🚫', '✍️', '🚶',
    '🏃', '🥗', '😴', '🎯', '🧠', '🎸', '🌿', '☕',
    '💊', '🧹', '📝', '🎧', '🚴', '🎨', '💰', '📞',
    '🙏', '☀️', '🛡️', '🍎', '🫁', '⏱️', '📖', '✨',
  ];

  const MOOD_CHOICES = [
    { emoji: '😄', label: 'Great' },
    { emoji: '🙂', label: 'Good' },
    { emoji: '😌', label: 'Calm' },
    { emoji: '🔥', label: 'Energized' },
    { emoji: '😐', label: 'Neutral' },
    { emoji: '😓', label: 'Tough' },
  ];

  const PRIORITY_OPTIONS = [
    { value: 'high', label: 'High', color: '#f43f5e' },
    { value: 'medium', label: 'Medium', color: '#f59e0b' },
    { value: 'low', label: 'Low', color: '#10b981' },
  ];

  const RECURRENCE_OPTIONS = [
    { value: 'none', label: 'One-time' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ];

  const VALID_HABIT_TYPES = new Set(['boolean', 'measurable', 'timer', 'quit']);
  const VALID_TIMES = new Set(['morning', 'afternoon', 'evening', 'anytime']);
  const VALID_FREQ_KINDS = new Set(['daily', 'specific_days', 'times_per_week', 'times_per_month', 'interval']);
  const VALID_LOG_STATUSES = new Set(['completed', 'partial', 'skipped', 'slipped', 'frozen']);
  const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);
  const VALID_RECURRENCES = new Set(['none', 'daily', 'weekly', 'monthly']);

  function getCategoryColor(categoryName) {
    const found = DEFAULT_CATEGORIES.find((c) => c.name.toLowerCase() === String(categoryName || '').toLowerCase());
    return found ? found.color : '#6366f1';
  }

  function createDefaultSettings() {
    return {
      theme: 'light',
      gamificationEnabled: true,
      streakFreezesAvailable: 3,
      streakFreezesUsedTotal: 0,
      globalRestDays: [],
      notificationsEnabled: true,
      soundEnabled: true,
      weekStartsOn: 1, // Monday
      schemaVersion: SCHEMA_VERSION,
    };
  }

  function createHabit(input) {
    const type = VALID_HABIT_TYPES.has(input.type) ? input.type : 'boolean';
    const rawFreq = input.frequency || {};
    const freqKind = VALID_FREQ_KINDS.has(rawFreq.kind) ? rawFreq.kind : 'daily';

    const frequency = { kind: freqKind };
    if (freqKind === 'specific_days') {
      frequency.daysOfWeek = Array.isArray(rawFreq.daysOfWeek) && rawFreq.daysOfWeek.length
        ? Array.from(new Set(rawFreq.daysOfWeek.map(Number).filter((n) => n >= 0 && n <= 6)))
        : [1, 2, 3, 4, 5];
    } else if (freqKind === 'times_per_week') {
      frequency.targetPerPeriod = HF.clamp(parseInt(rawFreq.targetPerPeriod, 10) || 3, 1, 7);
    } else if (freqKind === 'times_per_month') {
      frequency.targetPerPeriod = HF.clamp(parseInt(rawFreq.targetPerPeriod, 10) || 8, 1, 31);
    } else if (freqKind === 'interval') {
      frequency.intervalDays = HF.clamp(parseInt(rawFreq.intervalDays, 10) || 2, 1, 60);
    }

    let targetValue = 1;
    let unit = '';
    if (type === 'measurable') {
      targetValue = Math.max(1, Number(input.targetValue) || 1);
      unit = String(input.unit || 'times').trim();
    } else if (type === 'timer') {
      targetValue = Math.max(1, Number(input.targetValue) || 30);
      unit = 'mins';
    }

    const timerPreset = {
      mode: ['countdown', 'pomodoro', 'stopwatch'].includes(input.timerPreset?.mode)
        ? input.timerPreset.mode
        : 'countdown',
      workMins: HF.clamp(parseInt(input.timerPreset?.workMins, 10) || 25, 1, 180),
      breakMins: HF.clamp(parseInt(input.timerPreset?.breakMins, 10) || 5, 1, 60),
    };

    const reminder = {
      enabled: Boolean(input.reminder?.enabled),
      time: typeof input.reminder?.time === 'string' && /^\d{2}:\d{2}$/.test(input.reminder.time)
        ? input.reminder.time
        : '09:00',
    };

    const category = String(input.category || 'Health').trim() || 'Health';

    return {
      id: input.id || HF.uid('hab'),
      name: String(input.name || 'Untitled Habit').trim(),
      description: String(input.description || '').trim(),
      type,
      category,
      icon: input.icon || '✨',
      color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : getCategoryColor(category),
      timeOfDay: VALID_TIMES.has(input.timeOfDay) ? input.timeOfDay : 'anytime',
      frequency,
      targetValue,
      unit,
      timerPreset,
      reminder,
      restDays: Array.isArray(input.restDays)
        ? Array.from(new Set(input.restDays.map(Number).filter((n) => n >= 0 && n <= 6)))
        : [],
      archived: Boolean(input.archived),
      createdAt: HF.isValidDateStr(input.createdAt) ? input.createdAt : HF.todayStr(),
      order: typeof input.order === 'number' ? input.order : Date.now(),
    };
  }

  function createLogEntry(input) {
    const status = VALID_LOG_STATUSES.has(input.status) ? input.status : 'completed';
    return {
      habitId: String(input.habitId),
      date: HF.isValidDateStr(input.date) ? input.date : HF.todayStr(),
      status,
      value: Math.max(0, Number(input.value) || 0),
      note: String(input.note || '').trim(),
      mood: String(input.mood || ''),
      updatedAt: input.updatedAt || new Date().toISOString(),
    };
  }

  function createTask(input) {
    const subtasks = Array.isArray(input.subtasks)
      ? input.subtasks
          .filter((s) => s && String(s.title || '').trim())
          .map((s) => ({
            id: s.id || HF.uid('sub'),
            title: String(s.title).trim(),
            completed: Boolean(s.completed),
          }))
      : [];

    return {
      id: input.id || HF.uid('tsk'),
      title: String(input.title || 'Untitled Task').trim(),
      notes: String(input.notes || '').trim(),
      priority: VALID_PRIORITIES.has(input.priority) ? input.priority : 'medium',
      category: String(input.category || 'Productivity').trim() || 'Productivity',
      dueDate: HF.isValidDateStr(input.dueDate) ? input.dueDate : '',
      recurrence: VALID_RECURRENCES.has(input.recurrence) ? input.recurrence : 'none',
      completed: Boolean(input.completed),
      completedAt: HF.isValidDateStr(input.completedAt) ? input.completedAt : null,
      subtasks,
      createdAt: HF.isValidDateStr(input.createdAt) ? input.createdAt : HF.todayStr(),
    };
  }

  function validateAndNormalizeState(raw) {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Backup must be a JSON object.');
    }
    if (!Array.isArray(raw.habits)) {
      throw new Error('Missing or invalid "habits" array.');
    }
    if (!Array.isArray(raw.tasks)) {
      throw new Error('Missing or invalid "tasks" array.');
    }
    if (!raw.logs || typeof raw.logs !== 'object' || Array.isArray(raw.logs)) {
      throw new Error('Missing or invalid "logs" map.');
    }

    const habits = raw.habits.map((h, i) => createHabit(Object.assign({}, h, { order: typeof h.order === 'number' ? h.order : i })));
    const tasks = raw.tasks.map((t) => createTask(t));
    const logs = {};

    Object.keys(raw.logs).forEach((dateStr) => {
      if (!HF.isValidDateStr(dateStr)) return;
      const dayMap = raw.logs[dateStr];
      if (!dayMap || typeof dayMap !== 'object') return;
      const cleanDay = {};
      Object.keys(dayMap).forEach((habitId) => {
        const entry = dayMap[habitId];
        if (!entry || typeof entry !== 'object') return;
        if (!VALID_LOG_STATUSES.has(entry.status)) return;
        cleanDay[habitId] = createLogEntry(Object.assign({}, entry, { habitId, date: dateStr }));
      });
      if (Object.keys(cleanDay).length > 0) {
        logs[dateStr] = cleanDay;
      }
    });

    const defaults = createDefaultSettings();
    const s = raw.settings || {};
    const settings = {
      theme: s.theme === 'dark' ? 'dark' : 'light',
      gamificationEnabled: typeof s.gamificationEnabled === 'boolean' ? s.gamificationEnabled : defaults.gamificationEnabled,
      streakFreezesAvailable: HF.clamp(parseInt(s.streakFreezesAvailable, 10) >= 0 ? parseInt(s.streakFreezesAvailable, 10) : defaults.streakFreezesAvailable, 0, 99),
      streakFreezesUsedTotal: Math.max(0, parseInt(s.streakFreezesUsedTotal, 10) || 0),
      globalRestDays: Array.isArray(s.globalRestDays)
        ? Array.from(new Set(s.globalRestDays.map(Number).filter((n) => n >= 0 && n <= 6)))
        : [],
      notificationsEnabled: typeof s.notificationsEnabled === 'boolean' ? s.notificationsEnabled : defaults.notificationsEnabled,
      soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : defaults.soundEnabled,
      weekStartsOn: s.weekStartsOn === 0 ? 0 : 1,
      schemaVersion: SCHEMA_VERSION,
    };

    return { habits, logs, tasks, settings };
  }

  HF.Schema = {
    SCHEMA_VERSION,
    HABIT_TYPES,
    TIME_OF_DAY_GROUPS,
    DEFAULT_CATEGORIES,
    COLOR_SWATCHES,
    EMOJI_CHOICES,
    MOOD_CHOICES,
    PRIORITY_OPTIONS,
    RECURRENCE_OPTIONS,
    getCategoryColor,
    createDefaultSettings,
    createHabit,
    createLogEntry,
    createTask,
    validateAndNormalizeState,
  };
})(window);
