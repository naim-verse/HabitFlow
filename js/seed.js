/**
 * HabitFlow — Deterministic Sample / Seed Data Generator
 * Generates 140 days of realistic habit logs, 8 diverse habits (all 4 types,
 * all 4 time-of-day groups, all 5 categories, all frequency kinds), and 6 tasks
 * anchored dynamically to today's local calendar date.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;

  // Deterministic PRNG (Mulberry32) so first-load data is rich and reproducible
  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateSeedData() {
    const today = HF.todayStr();
    const historyDays = 140;
    const startDate = HF.addDays(today, -historyDays);
    const rng = createRng(20261225);

    const S = HF.Schema;

    const habits = [
      S.createHabit({
        id: 'hab_meditate',
        name: 'Morning Meditation',
        description: '10 minutes of quiet breathwork before checking phone.',
        type: 'boolean',
        category: 'Mindfulness',
        icon: '🧘',
        color: '#8b5cf6',
        timeOfDay: 'morning',
        frequency: { kind: 'daily' },
        reminder: { enabled: true, time: '07:15' },
        createdAt: startDate,
        order: 0,
      }),
      S.createHabit({
        id: 'hab_water',
        name: 'Drink Water',
        description: 'Stay hydrated throughout the day — 8 full glasses.',
        type: 'measurable',
        category: 'Health',
        icon: '💧',
        color: '#0ea5e9',
        timeOfDay: 'anytime',
        frequency: { kind: 'daily' },
        targetValue: 8,
        unit: 'glasses',
        reminder: { enabled: true, time: '10:00' },
        createdAt: startDate,
        order: 1,
      }),
      S.createHabit({
        id: 'hab_code',
        name: 'Deep Work Coding',
        description: 'Focused, distraction-free engineering or study block.',
        type: 'timer',
        category: 'Productivity',
        icon: '💻',
        color: '#6366f1',
        timeOfDay: 'morning',
        frequency: { kind: 'specific_days', daysOfWeek: [1, 2, 3, 4, 5] },
        targetValue: 60,
        unit: 'mins',
        timerPreset: { mode: 'pomodoro', workMins: 25, breakMins: 5 },
        reminder: { enabled: true, time: '09:30' },
        createdAt: startDate,
        order: 2,
      }),
      S.createHabit({
        id: 'hab_read',
        name: 'Read Non-Fiction',
        description: 'Wind down with at least 20 pages of a book.',
        type: 'measurable',
        category: 'Learning',
        icon: '📚',
        color: '#f59e0b',
        timeOfDay: 'evening',
        frequency: { kind: 'daily' },
        targetValue: 20,
        unit: 'pages',
        reminder: { enabled: true, time: '21:30' },
        createdAt: startDate,
        order: 3,
      }),
      S.createHabit({
        id: 'hab_workout',
        name: 'Strength Workout',
        description: 'Compound lifts or bodyweight conditioning session.',
        type: 'boolean',
        category: 'Fitness',
        icon: '🏋️',
        color: '#f43f5e',
        timeOfDay: 'afternoon',
        frequency: { kind: 'times_per_week', targetPerPeriod: 4 },
        reminder: { enabled: true, time: '17:30' },
        createdAt: startDate,
        order: 4,
      }),
      S.createHabit({
        id: 'hab_sugar',
        name: 'No Added Sugar',
        description: 'Skip sugary snacks, sodas, and desserts.',
        type: 'quit',
        category: 'Health',
        icon: '🚫',
        color: '#10b981',
        timeOfDay: 'anytime',
        frequency: { kind: 'daily' },
        reminder: { enabled: false, time: '20:00' },
        createdAt: startDate,
        order: 5,
      }),
      S.createHabit({
        id: 'hab_journal',
        name: 'Evening Journaling',
        description: 'Write 3 wins and 1 lesson from the day.',
        type: 'boolean',
        category: 'Mindfulness',
        icon: '✍️',
        color: '#ec4899',
        timeOfDay: 'evening',
        frequency: { kind: 'interval', intervalDays: 2 },
        reminder: { enabled: true, time: '22:00' },
        createdAt: startDate,
        order: 6,
      }),
      S.createHabit({
        id: 'hab_walk',
        name: 'Walk Outdoors',
        description: 'Fresh air walk away from screens.',
        type: 'timer',
        category: 'Fitness',
        icon: '🚶',
        color: '#14b8a6',
        timeOfDay: 'afternoon',
        frequency: { kind: 'specific_days', daysOfWeek: [0, 1, 3, 5] },
        targetValue: 30,
        unit: 'mins',
        timerPreset: { mode: 'countdown', workMins: 30, breakMins: 5 },
        reminder: { enabled: true, time: '16:30' },
        createdAt: startDate,
        order: 7,
      }),
    ];

    const notesPool = {
      hab_meditate: [
        { mood: '😌', note: 'Felt super calm and centered afterward.' },
        { mood: '😄', note: 'Best focus session this week.' },
        { mood: '🙂', note: 'Tried box breathing for 10 mins.' },
      ],
      hab_water: [
        { mood: '🔥', note: 'Hit target early by keeping a bottle at my desk.' },
        { mood: '🙂', note: 'Added lemon slices — helped a lot.' },
      ],
      hab_code: [
        { mood: '🔥', note: 'Shipped the whole module in two Pomodoros!' },
        { mood: '😄', note: 'Zero notifications, pure flow state.' },
        { mood: '😐', note: 'Slightly tired but still finished the block.' },
      ],
      hab_read: [
        { mood: '😌', note: 'Great chapter on compounding habits.' },
        { mood: '😄', note: 'Read 32 pages — could not put it down.' },
      ],
      hab_workout: [
        { mood: '🔥', note: 'New personal record on squats!' },
        { mood: '😓', note: 'Low energy going in, glad I showed up.' },
      ],
      hab_sugar: [
        { mood: '😄', note: 'Swapped afternoon dessert for berries.' },
        { mood: '😓', note: 'Had birthday cake at dinner — resetting tomorrow.' },
      ],
      hab_journal: [
        { mood: '😌', note: 'Cleared my head nicely before sleep.' },
      ],
      hab_walk: [
        { mood: '🙂', note: 'Golden hour walk around the park.' },
      ],
    };

    const logs = {};
    const addLog = (dateStr, entry) => {
      if (!logs[dateStr]) logs[dateStr] = {};
      logs[dateStr][entry.habitId] = S.createLogEntry(Object.assign({}, entry, { date: dateStr }));
    };

    // Base historical completion probabilities tuned so insights are compelling
    const probMap = {
      hab_meditate: 0.89,
      hab_water: 0.82,
      hab_code: 0.84,
      hab_read: 0.78,
      hab_workout: 0.76,
      hab_sugar: 0.91,
      hab_journal: 0.48, // Intentionally lower so "Needs Attention" highlights it
      hab_walk: 0.74,
    };

    const settings = S.createDefaultSettings();
    settings.streakFreezesAvailable = 3;
    settings.streakFreezesUsedTotal = 2;

    // Populate past days (historyDays .. 1 day ago)
    for (let offset = historyDays; offset >= 1; offset--) {
      const dStr = HF.addDays(today, -offset);
      const dow = HF.getWeekday(dStr);
      // Slight weekend variance to make "best weekday" realistic
      const dayBoost = dow === 2 || dow === 3 ? 0.08 : dow === 6 ? -0.1 : 0;

      // Track weekly workouts to cap around 4/week naturally
      habits.forEach((h) => {
        const scheduled = HF.Streaks
          ? HF.Streaks.isHabitScheduledOnDate(h, dStr, settings)
          : true;

        if (h.frequency.kind === 'times_per_week') {
          // Only attempt workout ~57% of days (~4/week)
          if (rng() > 0.57) return;
        } else if (!scheduled) {
          return;
        }

        // Force a crisp recent 18-day streak on Meditation and clean 22-day streak on Sugar
        let forceComplete = false;
        let forceFreeze = false;
        let forceSlip = false;
        if (h.id === 'hab_meditate' && offset <= 18) forceComplete = true;
        if (h.id === 'hab_meditate' && offset === 8) {
          forceComplete = false;
          forceFreeze = true;
        }
        if (h.id === 'hab_sugar' && offset <= 22) forceComplete = true;
        if (h.id === 'hab_sugar' && offset === 23) forceSlip = true;
        if (h.id === 'hab_read' && offset === 14) forceFreeze = true;

        // Keep journaling lower recently
        const pBase = h.id === 'hab_journal' && offset <= 30 ? 0.4 : probMap[h.id];
        const p = HF.clamp(pBase + dayBoost, 0.2, 0.98);
        const roll = rng();

        if (forceFreeze) {
          addLog(dStr, {
            habitId: h.id,
            status: 'frozen',
            value: 0,
            mood: '😌',
            note: 'Travel day — streak freeze used.',
          });
          return;
        }

        if (forceSlip) {
          addLog(dStr, {
            habitId: h.id,
            status: 'slipped',
            value: 0,
            mood: '😓',
            note: 'Had birthday cake at dinner — resetting tomorrow.',
          });
          return;
        }

        if (forceComplete || roll < p) {
          const val = h.type === 'measurable' || h.type === 'timer'
            ? h.targetValue + (rng() > 0.72 ? Math.ceil(rng() * (h.type === 'timer' ? 15 : 4)) : 0)
            : 1;
          const pool = notesPool[h.id] || [];
          const includeNote = pool.length > 0 && (offset === 1 || offset === 3 || offset === 7 || rng() < 0.045);
          const picked = includeNote ? pool[Math.floor(rng() * pool.length)] : null;
          addLog(dStr, {
            habitId: h.id,
            status: 'completed',
            value: val,
            mood: picked ? picked.mood : '',
            note: picked ? picked.note : '',
          });
        } else if (roll < p + 0.08 && h.type !== 'quit') {
          if (h.type === 'measurable' || h.type === 'timer') {
            addLog(dStr, {
              habitId: h.id,
              status: 'partial',
              value: Math.max(1, Math.floor(h.targetValue * (0.3 + rng() * 0.45))),
              mood: '',
              note: '',
            });
          } else {
            addLog(dStr, {
              habitId: h.id,
              status: 'skipped',
              value: 0,
              mood: '',
              note: '',
            });
          }
        } else if (h.type === 'quit' && rng() < 0.35) {
          addLog(dStr, {
            habitId: h.id,
            status: 'slipped',
            value: 0,
            mood: '😓',
            note: '',
          });
        }
      });
    }

    // Seed thoughtful state for TODAY so the Today View looks active & inviting immediately
    addLog(today, {
      habitId: 'hab_meditate',
      status: 'completed',
      value: 1,
      mood: '😌',
      note: 'Started the morning calm and focused.',
    });
    addLog(today, {
      habitId: 'hab_water',
      status: 'partial',
      value: 5,
      mood: '',
      note: '',
    });
    addLog(today, {
      habitId: 'hab_code',
      status: 'partial',
      value: 25,
      mood: '🔥',
      note: 'Finished first Pomodoro sprint!',
    });

    const tasks = [
      S.createTask({
        id: 'tsk_quarterly',
        title: 'Finalize Q4 personal review',
        notes: 'Summarize wins, lessons, and top 3 focus areas for next quarter.',
        priority: 'high',
        category: 'Productivity',
        dueDate: today,
        recurrence: 'none',
        completed: false,
        subtasks: [
          { id: 'sub_1', title: 'Review habit consistency trends', completed: true },
          { id: 'sub_2', title: 'Draft next quarter goals', completed: false },
          { id: 'sub_3', title: 'Prune low-value commitments', completed: false },
        ],
        createdAt: HF.addDays(today, -3),
      }),
      S.createTask({
        id: 'tsk_groceries',
        title: 'Weekly healthy meal prep & groceries',
        notes: 'Stock up on protein, greens, berries, and oats.',
        priority: 'medium',
        category: 'Health',
        dueDate: today,
        recurrence: 'weekly',
        completed: false,
        subtasks: [
          { id: 'sub_4', title: 'Check pantry staples', completed: true },
          { id: 'sub_5', title: 'Pick up fresh produce', completed: false },
        ],
        createdAt: HF.addDays(today, -2),
      }),
      S.createTask({
        id: 'tsk_dentist',
        title: 'Confirm dental check-up appointment',
        notes: 'Call the clinic before 5 PM to confirm slot.',
        priority: 'high',
        category: 'Health',
        dueDate: HF.addDays(today, -1), // Overdue
        recurrence: 'none',
        completed: false,
        subtasks: [],
        createdAt: HF.addDays(today, -6),
      }),
      S.createTask({
        id: 'tsk_book',
        title: 'Pick next non-fiction book',
        notes: 'Shortlist: Atomic Habits, Deep Work, or Thinking in Systems.',
        priority: 'low',
        category: 'Learning',
        dueDate: HF.addDays(today, 2),
        recurrence: 'none',
        completed: false,
        subtasks: [],
        createdAt: HF.addDays(today, -1),
      }),
      S.createTask({
        id: 'tsk_backup',
        title: 'Verify Chhondo (ছন্দ) cloud backup',
        notes: 'Check Google Drive auto-backup status or export a JSON snapshot.',
        priority: 'medium',
        category: 'Productivity',
        dueDate: HF.addDays(today, 6),
        recurrence: 'monthly',
        completed: false,
        subtasks: [],
        createdAt: HF.addDays(today, -10),
      }),
      S.createTask({
        id: 'tsk_shoes',
        title: 'Replace running shoes',
        notes: 'Current pair hit 500 km.',
        priority: 'low',
        category: 'Fitness',
        dueDate: HF.addDays(today, -2),
        recurrence: 'none',
        completed: true,
        completedAt: HF.addDays(today, -2),
        subtasks: [
          { id: 'sub_6', title: 'Compare cushioning reviews', completed: true },
          { id: 'sub_7', title: 'Order size 10', completed: true },
        ],
        createdAt: HF.addDays(today, -12),
      }),
    ];

    return {
      profile: S.createDefaultProfile(),
      categories: S.createDefaultCategories(),
      habits,
      logs,
      tasks: tasks.map((t, i) => Object.assign({}, t, { order: i })),
      settings,
    };
  }

  HF.Seed = { generateSeedData };
})(window);
