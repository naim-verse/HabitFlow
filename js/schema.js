/**
 * Chhondo (ছন্দ) — Data Model / Schema, Constants, Factories & Validators
 *
 * Core Collections:
 *   1. profile{}  — User identity (name, bio, email, photo, dailyGoalNote)
 *   2. habits[]   — Habit definitions (boolean | measurable | timer | quit)
 *   3. logs{}     — Map<YYYY-MM-DD, Map<habitId, LogEntry>>
 *   4. tasks[]    — One-time or recurring tasks with priority & subtasks
 *   5. settings{} — Theme, gamification, streak freezes, rest days, reminders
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
    { id: 'cat_health', name: 'Health', color: '#16a34a' },
    { id: 'cat_productivity', name: 'Productivity', color: '#146337' },
    { id: 'cat_mindfulness', name: 'Mindfulness', color: '#0d9488' },
    { id: 'cat_learning', name: 'Learning', color: '#d98e04' },
    { id: 'cat_fitness', name: 'Fitness', color: '#e11d48' },
  ];

  const COLOR_PALETTES = [
    {
      id: 'emerald',
      name: 'Emerald',
      swatch: '#146337',
      light: { accent: '#146337', hover: '#0E4D2B', soft: 'rgba(20,99,55,0.12)', text: '#11532F', hm1: '#BCE2C6', hm2: '#68C185', hm3: '#228B4E', hm4: '#0E4D2B' },
      dark:  { accent: '#2ECC71', hover: '#22B862', soft: 'rgba(46,204,113,0.16)', text: '#6EE7B7', hm1: '#13442B', hm2: '#1C7043', hm3: '#2CA564', hm4: '#4ADE80' },
    },
    {
      id: 'ocean',
      name: 'Ocean Teal',
      swatch: '#0D9488',
      light: { accent: '#0D9488', hover: '#0F766E', soft: 'rgba(13,148,136,0.12)', text: '#0F766E', hm1: '#B5EAE4', hm2: '#5FD1C5', hm3: '#0D9488', hm4: '#115E59' },
      dark:  { accent: '#2DD4BF', hover: '#14B8A6', soft: 'rgba(45,212,191,0.16)', text: '#5EEAD4', hm1: '#134E4A', hm2: '#0F766E', hm3: '#14B8A6', hm4: '#2DD4BF' },
    },
    {
      id: 'blue',
      name: 'Royal Blue',
      swatch: '#2563EB',
      light: { accent: '#2563EB', hover: '#1D4ED8', soft: 'rgba(37,99,235,0.12)', text: '#1D4ED8', hm1: '#BFDBFE', hm2: '#60A5FA', hm3: '#2563EB', hm4: '#1E40AF' },
      dark:  { accent: '#60A5FA', hover: '#3B82F6', soft: 'rgba(96,165,250,0.16)', text: '#93C5FD', hm1: '#1E3A8A', hm2: '#1D4ED8', hm3: '#3B82F6', hm4: '#60A5FA' },
    },
    {
      id: 'amber',
      name: 'Sunset Amber',
      swatch: '#D97706',
      light: { accent: '#D97706', hover: '#B45309', soft: 'rgba(217,119,6,0.12)', text: '#B45309', hm1: '#FDE68A', hm2: '#FBBF24', hm3: '#D97706', hm4: '#92400E' },
      dark:  { accent: '#FBBF24', hover: '#F59E0B', soft: 'rgba(251,191,36,0.16)', text: '#FDE68A', hm1: '#78350F', hm2: '#B45309', hm3: '#F59E0B', hm4: '#FBBF24' },
    },
    {
      id: 'rose',
      name: 'Rose Berry',
      swatch: '#E11D48',
      light: { accent: '#E11D48', hover: '#BE123C', soft: 'rgba(225,29,72,0.12)', text: '#BE123C', hm1: '#FECDD3', hm2: '#FB7185', hm3: '#E11D48', hm4: '#9F1239' },
      dark:  { accent: '#FB7185', hover: '#F43F5E', soft: 'rgba(251,113,133,0.16)', text: '#FDA4AF', hm1: '#881337', hm2: '#BE123C', hm3: '#F43F5E', hm4: '#FB7185' },
    },
    {
      id: 'violet',
      name: 'Deep Violet',
      swatch: '#7C3AED',
      light: { accent: '#7C3AED', hover: '#6D28D9', soft: 'rgba(124,58,237,0.12)', text: '#6D28D9', hm1: '#DDD6FE', hm2: '#A78BFA', hm3: '#7C3AED', hm4: '#5B21B6' },
      dark:  { accent: '#A78BFA', hover: '#8B5CF6', soft: 'rgba(167,139,250,0.16)', text: '#C4B5FD', hm1: '#4C1D95', hm2: '#6D28D9', hm3: '#8B5CF6', hm4: '#A78BFA' },
    },
    {
      id: 'slate',
      name: 'Minimal Slate',
      swatch: '#334155',
      light: { accent: '#334155', hover: '#1E293B', soft: 'rgba(51,65,85,0.12)', text: '#1E293B', hm1: '#CBD5E1', hm2: '#94A3B8', hm3: '#475569', hm4: '#1E293B' },
      dark:  { accent: '#94A3B8', hover: '#CBD5E1', soft: 'rgba(148,163,184,0.16)', text: '#E2E8F0', hm1: '#1E293B', hm2: '#334155', hm3: '#64748B', hm4: '#94A3B8' },
    },
  ];

  const COLOR_SWATCHES = [
    '#146337', // Chhondo Forest
    '#16a34a', // Emerald
    '#5a943b', // Leaf Green
    '#0d9488', // Teal
    '#0284c7', // Sky
    '#d98e04', // Sunrise Gold
    '#ea580c', // Amber Orange
    '#e11d48', // Rose
    '#7c3aed', // Violet
    '#475569', // Slate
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
  const VALID_LOG_STATUSES = new Set(['completed', 'partial', 'skipped', 'slipped', 'frozen', 'pending']);
  const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);
  const VALID_RECURRENCES = new Set(['none', 'daily', 'weekly', 'monthly']);

  function createDefaultCategories() {
    return DEFAULT_CATEGORIES.map((c) => ({ id: c.id, name: c.name, color: c.color }));
  }

  function normalizeCategories(raw) {
    if (!Array.isArray(raw) || raw.length === 0) {
      return createDefaultCategories();
    }
    const seenNames = new Set();
    const out = [];
    raw.forEach((c, idx) => {
      if (!c) return;
      const name = String(c.name || '').trim().slice(0, 40);
      if (!name) return;
      const low = name.toLowerCase();
      if (seenNames.has(low)) return;
      seenNames.add(low);
      out.push({
        id: c.id || ('cat_' + idx + '_' + low.replace(/[^a-z0-9]+/g, '')),
        name,
        color: /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : '#146337',
      });
    });
    return out.length ? out : createDefaultCategories();
  }

  function getCategoryColor(categoryName, categoriesList) {
    const target = String(categoryName || '').toLowerCase();
    const list = Array.isArray(categoriesList)
      ? categoriesList
      : (HF.Store && typeof HF.Store.getState === 'function' ? HF.Store.getState().categories : DEFAULT_CATEGORIES);
    if (Array.isArray(list)) {
      const found = list.find((c) => String(c.name || '').toLowerCase() === target);
      if (found) return found.color;
    }
    const fallback = DEFAULT_CATEGORIES.find((c) => c.name.toLowerCase() === target);
    return fallback ? fallback.color : '#146337';
  }

  function createDefaultProfile() {
    return {
      name: '',
      bio: '',
      email: '',
      photoDataUrl: '',
      dailyGoalNote: '',
      joinedAt: HF.todayStr(),
    };
  }

  function normalizeProfile(raw) {
    const defaults = createDefaultProfile();
    if (!raw || typeof raw !== 'object') return defaults;
    const rawPhoto = typeof raw.photoDataUrl === 'string' ? raw.photoDataUrl.trim() : '';
    const safePhoto = (rawPhoto === '' || rawPhoto.startsWith('data:image/') || rawPhoto.startsWith('https://'))
      ? rawPhoto
      : '';
    return {
      name: String(raw.name || '').trim().slice(0, 80),
      bio: String(raw.bio || '').trim().slice(0, 200),
      email: String(raw.email || '').trim().slice(0, 120),
      photoDataUrl: safePhoto,
      dailyGoalNote: String(raw.dailyGoalNote || '').trim().slice(0, 140),
      joinedAt: HF.isValidDateStr(raw.joinedAt) ? raw.joinedAt : defaults.joinedAt,
    };
  }

  function createDefaultSettings() {
    return {
      theme: 'light',
      accentPreset: 'emerald',
      customAccent: '#146337',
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

  function createEmptyState() {
    return {
      profile: createDefaultProfile(),
      categories: createDefaultCategories(),
      habits: [],
      logs: {},
      tasks: [],
      settings: createDefaultSettings(),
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

    const reminder = {
      enabled: Boolean(input.reminder?.enabled),
      time: typeof input.reminder?.time === 'string' && /^\d{2}:\d{2}$/.test(input.reminder.time)
        ? input.reminder.time
        : '09:00',
    };

    return {
      id: input.id || HF.uid('tsk'),
      title: String(input.title || 'Untitled Task').trim(),
      notes: String(input.notes || '').trim(),
      priority: VALID_PRIORITIES.has(input.priority) ? input.priority : 'medium',
      category: String(input.category || 'Productivity').trim() || 'Productivity',
      dueDate: HF.isValidDateStr(input.dueDate) ? input.dueDate : '',
      recurrence: VALID_RECURRENCES.has(input.recurrence) ? input.recurrence : 'none',
      reminder,
      completed: Boolean(input.completed),
      completedAt: HF.isValidDateStr(input.completedAt) ? input.completedAt : null,
      subtasks,
      createdAt: HF.isValidDateStr(input.createdAt) ? input.createdAt : HF.todayStr(),
      order: typeof input.order === 'number' ? input.order : Date.now(),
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
    const tasks = raw.tasks.map((t, i) => createTask(Object.assign({}, t, { order: typeof t.order === 'number' ? t.order : i })));
    const categories = normalizeCategories(raw.categories);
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
    const validPresets = new Set(COLOR_PALETTES.map((p) => p.id).concat(['custom']));
    const settings = {
      theme: s.theme === 'dark' ? 'dark' : 'light',
      accentPreset: validPresets.has(s.accentPreset) ? s.accentPreset : defaults.accentPreset,
      customAccent: /^#[0-9a-fA-F]{6}$/.test(s.customAccent) ? s.customAccent : defaults.customAccent,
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

    return {
      profile: normalizeProfile(raw.profile),
      categories,
      habits,
      logs,
      tasks,
      settings,
    };
  }

  HF.Schema = {
    SCHEMA_VERSION,
    HABIT_TYPES,
    TIME_OF_DAY_GROUPS,
    DEFAULT_CATEGORIES,
    COLOR_PALETTES,
    COLOR_SWATCHES,
    EMOJI_CHOICES,
    MOOD_CHOICES,
    PRIORITY_OPTIONS,
    RECURRENCE_OPTIONS,
    getCategoryColor,
    createDefaultCategories,
    normalizeCategories,
    createDefaultProfile,
    normalizeProfile,
    createDefaultSettings,
    createEmptyState,
    createHabit,
    createLogEntry,
    createTask,
    validateAndNormalizeState,
  };
})(window);
