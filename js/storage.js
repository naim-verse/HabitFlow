/**
 * HabitFlow — Pub/Sub LocalStorage Store + JSON / CSV Import & Export
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const STORAGE_KEY = 'habitflow_state_v1';

  let state = null;
  const listeners = new Set();

  function loadInitialState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = HF.Schema.validateAndNormalizeState(parsed);
        return;
      }
    } catch (err) {
      console.warn('HabitFlow: Failed to load saved state, seeding sample data.', err);
    }
    state = HF.Seed.generateSeedData();
    persist();
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('HabitFlow: Unable to persist to localStorage.', err);
    }
  }

  function emit(reason) {
    persist();
    listeners.forEach((fn) => {
      try {
        fn(state, reason);
      } catch (err) {
        console.error('HabitFlow subscriber error:', err);
      }
    });
  }

  function getState() {
    if (!state) loadInitialState();
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  // ── Habit Actions ────────────────────────────────────────────────────
  function addHabit(input) {
    const habit = HF.Schema.createHabit(Object.assign({}, input, { order: state.habits.length }));
    state.habits.push(habit);
    emit('habit:add');
    return habit;
  }

  function updateHabit(id, patch) {
    const idx = state.habits.findIndex((h) => h.id === id);
    if (idx === -1) return null;
    const merged = Object.assign({}, state.habits[idx], patch, { id });
    state.habits[idx] = HF.Schema.createHabit(merged);
    emit('habit:update');
    return state.habits[idx];
  }

  function deleteHabit(id) {
    state.habits = state.habits.filter((h) => h.id !== id);
    Object.keys(state.logs).forEach((d) => {
      if (state.logs[d][id]) {
        delete state.logs[d][id];
        if (Object.keys(state.logs[d]).length === 0) delete state.logs[d];
      }
    });
    emit('habit:delete');
  }

  function toggleArchiveHabit(id) {
    const h = state.habits.find((item) => item.id === id);
    if (!h) return null;
    h.archived = !h.archived;
    emit('habit:archive');
    return h;
  }

  // ── Habit Log Actions ────────────────────────────────────────────────
  function logHabit(habitId, dateStr, patch) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return null;
    const d = HF.isValidDateStr(dateStr) ? dateStr : HF.todayStr();
    const prev = state.logs[d]?.[habitId];

    // If caller passes null patch, remove the log entry completely (undo)
    if (patch === null) {
      if (state.logs[d]?.[habitId]) {
        delete state.logs[d][habitId];
        if (Object.keys(state.logs[d]).length === 0) delete state.logs[d];
        emit('log:remove');
      }
      return null;
    }

    const merged = Object.assign(
      {
        habitId,
        date: d,
        status: prev?.status || 'completed',
        value: prev?.value || 0,
        note: prev?.note || '',
        mood: prev?.mood || '',
      },
      patch,
      { habitId, date: d, updatedAt: new Date().toISOString() }
    );

    // Auto-derive completed / partial for measurable and timer habits when value changes
    if ((habit.type === 'measurable' || habit.type === 'timer') &&
        patch.value !== undefined &&
        patch.status === undefined) {
      if (merged.value >= habit.targetValue) {
        merged.status = 'completed';
      } else if (merged.value > 0) {
        merged.status = 'partial';
      } else {
        // Value dropped back to 0 — clear entry if no note/mood
        if (!merged.note && !merged.mood) {
          if (state.logs[d]?.[habitId]) {
            delete state.logs[d][habitId];
            if (Object.keys(state.logs[d]).length === 0) delete state.logs[d];
          }
          emit('log:update');
          return null;
        }
        merged.status = 'skipped';
      }
    }

    if (!state.logs[d]) state.logs[d] = {};
    state.logs[d][habitId] = HF.Schema.createLogEntry(merged);
    emit('log:update');
    return state.logs[d][habitId];
  }

  function toggleBooleanHabit(habitId, dateStr) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return { completed: false };
    const existing = state.logs[dateStr]?.[habitId];
    if (existing && existing.status === 'completed') {
      // Preserve note/mood if present, otherwise clear entry
      if (existing.note || existing.mood) {
        logHabit(habitId, dateStr, { status: 'skipped', value: 0 });
      } else {
        logHabit(habitId, dateStr, null);
      }
      return { completed: false };
    }
    logHabit(habitId, dateStr, { status: 'completed', value: habit.targetValue || 1 });
    return { completed: true };
  }

  function applyStreakFreeze(habitId, dateStr) {
    if (state.settings.streakFreezesAvailable <= 0) {
      return { ok: false, error: 'No streak freezes remaining. Replenish in Settings.' };
    }
    const existing = state.logs[dateStr]?.[habitId];
    if (existing?.status === 'frozen') {
      return { ok: false, error: 'Already frozen for this day.' };
    }
    state.settings.streakFreezesAvailable -= 1;
    state.settings.streakFreezesUsedTotal += 1;
    logHabit(habitId, dateStr, {
      status: 'frozen',
      value: 0,
      note: existing?.note || 'Streak freeze applied.',
    });
    return { ok: true };
  }

  function removeStreakFreeze(habitId, dateStr) {
    const existing = state.logs[dateStr]?.[habitId];
    if (!existing || existing.status !== 'frozen') return false;
    state.settings.streakFreezesAvailable = Math.min(99, state.settings.streakFreezesAvailable + 1);
    state.settings.streakFreezesUsedTotal = Math.max(0, state.settings.streakFreezesUsedTotal - 1);
    logHabit(habitId, dateStr, null);
    return true;
  }

  // ── Task Actions ─────────────────────────────────────────────────────
  function addTask(input) {
    const task = HF.Schema.createTask(input);
    state.tasks.unshift(task);
    emit('task:add');
    return task;
  }

  function updateTask(id, patch) {
    const idx = state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const merged = Object.assign({}, state.tasks[idx], patch, { id });
    state.tasks[idx] = HF.Schema.createTask(merged);
    emit('task:update');
    return state.tasks[idx];
  }

  function deleteTask(id) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    emit('task:delete');
  }

  function getNextRecurrenceDate(dueDateStr, recurrence) {
    const base = HF.isValidDateStr(dueDateStr) ? dueDateStr : HF.todayStr();
    if (recurrence === 'daily') return HF.addDays(base, 1);
    if (recurrence === 'weekly') return HF.addDays(base, 7);
    if (recurrence === 'monthly') return HF.addMonths(base, 1);
    return base;
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return null;

    if (!task.completed && task.recurrence && task.recurrence !== 'none') {
      // Advance recurring task to next due date and reset subtasks
      const nextDue = getNextRecurrenceDate(task.dueDate, task.recurrence);
      task.dueDate = nextDue;
      task.completed = false;
      task.completedAt = HF.todayStr();
      task.subtasks = task.subtasks.map((s) => Object.assign({}, s, { completed: false }));
      emit('task:recur');
      return { task, recurredTo: nextDue };
    }

    task.completed = !task.completed;
    task.completedAt = task.completed ? HF.todayStr() : null;
    emit('task:toggle');
    return { task, recurredTo: null };
  }

  function toggleSubtask(taskId, subtaskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return null;
    const sub = task.subtasks.find((s) => s.id === subtaskId);
    if (!sub) return null;
    sub.completed = !sub.completed;
    emit('subtask:toggle');
    return sub;
  }

  function addSubtask(taskId, title) {
    const clean = String(title || '').trim();
    if (!clean) return null;
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return null;
    const sub = { id: HF.uid('sub'), title: clean, completed: false };
    task.subtasks.push(sub);
    emit('subtask:add');
    return sub;
  }

  function deleteSubtask(taskId, subtaskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.subtasks = task.subtasks.filter((s) => s.id !== subtaskId);
    emit('subtask:delete');
  }

  // ── Settings & Reset Actions ─────────────────────────────────────────
  function updateSettings(patch) {
    state.settings = Object.assign({}, state.settings, patch);
    emit('settings:update');
    return state.settings;
  }

  function resetToSampleData() {
    state = HF.Seed.generateSeedData();
    emit('data:reset');
    return state;
  }

  function clearAllData() {
    state = {
      habits: [],
      logs: {},
      tasks: [],
      settings: HF.Schema.createDefaultSettings(),
    };
    emit('data:clear');
    return state;
  }

  // ── Export & Import (JSON & CSV) ─────────────────────────────────────
  function triggerDownload(filename, content, mimeType) {
    if (global.AndroidBridge && typeof global.AndroidBridge.saveFile === 'function') {
      global.AndroidBridge.saveFile(filename, content, mimeType || 'application/octet-stream');
      return;
    }
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    const payload = {
      app: 'HabitFlow',
      exportedAt: new Date().toISOString(),
      schemaVersion: HF.Schema.SCHEMA_VERSION,
      habits: state.habits,
      logs: state.logs,
      tasks: state.tasks,
      settings: state.settings,
    };
    const filename = 'habitflow-backup-' + HF.todayStr() + '.json';
    triggerDownload(filename, JSON.stringify(payload, null, 2), 'application/json');
    return filename;
  }

  function importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const validated = HF.Schema.validateAndNormalizeState(parsed);
    state = validated;
    emit('data:import');
    return {
      habits: state.habits.length,
      logsDays: Object.keys(state.logs).length,
      tasks: state.tasks.length,
    };
  }

  function csvEscape(val) {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell);
          cell = '';
        } else if (ch === '\r') {
          // ignore CR, handle LF next
        } else if (ch === '\n') {
          row.push(cell);
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    row.push(cell);
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  function exportCSV() {
    const headers = [
      'date', 'habit_id', 'habit_name', 'habit_type', 'category',
      'status', 'value', 'target_value', 'unit', 'mood', 'note',
    ];
    const habitById = {};
    state.habits.forEach((h) => { habitById[h.id] = h; });

    const lines = [headers.join(',')];
    const dates = Object.keys(state.logs).sort();
    dates.forEach((d) => {
      Object.keys(state.logs[d]).forEach((hid) => {
        const entry = state.logs[d][hid];
        const h = habitById[hid];
        lines.push([
          d,
          hid,
          h ? h.name : '',
          h ? h.type : '',
          h ? h.category : '',
          entry.status,
          entry.value,
          h ? h.targetValue : '',
          h ? h.unit : '',
          entry.mood,
          entry.note,
        ].map(csvEscape).join(','));
      });
    });

    const filename = 'habitflow-logs-' + HF.todayStr() + '.csv';
    triggerDownload(filename, lines.join('\r\n'), 'text/csv;charset=utf-8;');
    return filename;
  }

  function importCSV(csvText) {
    const rows = parseCSV(csvText);
    if (rows.length < 2) {
      throw new Error('CSV file must include a header row and at least one data row.');
    }
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const col = (name) => header.indexOf(name);
    const iDate = col('date');
    const iHabitId = col('habit_id');
    const iHabitName = col('habit_name');
    const iStatus = col('status');

    if (iDate === -1 || iStatus === -1 || (iHabitId === -1 && iHabitName === -1)) {
      throw new Error('CSV requires "date", "status", and "habit_id" or "habit_name" columns.');
    }

    const iType = col('habit_type');
    const iCat = col('category');
    const iVal = col('value');
    const iTarget = col('target_value');
    const iUnit = col('unit');
    const iMood = col('mood');
    const iNote = col('note');

    let importedLogs = 0;
    let createdHabits = 0;

    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      const dateStr = (cells[iDate] || '').trim();
      const status = (cells[iStatus] || '').trim().toLowerCase();
      if (!HF.isValidDateStr(dateStr)) continue;
      if (!['completed', 'partial', 'skipped', 'slipped', 'frozen'].includes(status)) continue;

      let hid = iHabitId !== -1 ? (cells[iHabitId] || '').trim() : '';
      const hName = iHabitName !== -1 ? (cells[iHabitName] || '').trim() : '';
      let habit = state.habits.find((h) => h.id === hid) ||
                  (hName ? state.habits.find((h) => h.name.toLowerCase() === hName.toLowerCase()) : null);

      if (!habit && hName) {
        habit = HF.Schema.createHabit({
          id: hid || HF.uid('hab'),
          name: hName,
          type: iType !== -1 ? cells[iType] : 'boolean',
          category: iCat !== -1 ? cells[iCat] : 'Health',
          targetValue: iTarget !== -1 ? Number(cells[iTarget]) || 1 : 1,
          unit: iUnit !== -1 ? cells[iUnit] : '',
          createdAt: dateStr,
        });
        state.habits.push(habit);
        createdHabits++;
      }
      if (!habit) continue;

      if (!state.logs[dateStr]) state.logs[dateStr] = {};
      state.logs[dateStr][habit.id] = HF.Schema.createLogEntry({
        habitId: habit.id,
        date: dateStr,
        status,
        value: iVal !== -1 ? Number(cells[iVal]) || 0 : (status === 'completed' ? habit.targetValue || 1 : 0),
        mood: iMood !== -1 ? cells[iMood] : '',
        note: iNote !== -1 ? cells[iNote] : '',
      });
      importedLogs++;
    }

    emit('data:import');
    return { importedLogs, createdHabits };
  }

  HF.Store = {
    STORAGE_KEY,
    getState,
    subscribe,
    addHabit,
    updateHabit,
    deleteHabit,
    toggleArchiveHabit,
    logHabit,
    toggleBooleanHabit,
    applyStreakFreeze,
    removeStreakFreeze,
    addTask,
    updateTask,
    deleteTask,
    toggleTask,
    toggleSubtask,
    addSubtask,
    deleteSubtask,
    updateSettings,
    resetToSampleData,
    clearAllData,
    exportJSON,
    importJSON,
    exportCSV,
    importCSV,
  };
})(window);
