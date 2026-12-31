/**
 * Chhondo (ছন্দ) — Today View
 * Compact hero with side-by-side ring, collapsible filters, midnight rollover fix,
 * personalized greeting, and quick habit/task check-ins above the fold.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  let lastToday = HF.todayStr();
  const viewState = {
    selectedDate: lastToday,
    search: '',
    category: 'all',
    timeOfDay: 'all',
    status: 'all',
    filtersOpen: false,
    expandedTasks: new Set(),
  };

  function getHabitStatusKey(habit, entry) {
    if (!entry || entry.status === 'pending') return 'pending';
    if (HF.Streaks.isLogComplete(habit, entry)) return 'completed';
    if (entry.status === 'frozen') return 'frozen';
    if (entry.status === 'skipped' || entry.status === 'slipped') return 'skipped';
    return 'pending';
  }

  function countActiveFilters() {
    let n = 0;
    if (viewState.category !== 'all') n++;
    if (viewState.timeOfDay !== 'all') n++;
    if (viewState.status !== 'all') n++;
    return n;
  }

  function renderHabitCard(habit, entry, state, dateStr) {
    const streak = HF.Streaks.computeHabitStreaks(habit, state.logs, state.settings, HF.todayStr());
    const complete = HF.Streaks.isLogComplete(habit, entry);
    const status = entry?.status || '';
    const isFrozen = status === 'frozen';
    const isSkipped = status === 'skipped';
    const isSlipped = status === 'slipped';
    const val = Number(entry?.value) || 0;
    const pct = habit.targetValue > 0 ? HF.clamp(Math.round((val / habit.targetValue) * 100), 0, 100) : 0;

    let cardClasses = 'habit-card';
    if (complete) cardClasses += ' is-completed';
    else if (isFrozen) cardClasses += ' is-frozen';
    else if (isSlipped) cardClasses += ' is-slipped';
    else if (isSkipped) cardClasses += ' is-skipped';

    const streakLabel =
      streak.streakUnit === 'day'
        ? streak.currentStreak + 'd streak'
        : streak.periodProgress + '/' + streak.periodTarget + ' ' + streak.periodLabel;

    let rightControlHtml = '';
    if (habit.type === 'boolean') {
      rightControlHtml =
        '<button type="button" class="habit-check-btn' + (complete ? ' checked' : '') + '" ' +
          'data-act="toggle-bool" data-hid="' + esc(habit.id) + '" aria-label="Toggle ' + esc(habit.name) + '">' +
          HF.icon('check', 18) +
        '</button>';
    } else if (habit.type === 'quit') {
      rightControlHtml = complete
        ? '<span class="pill pill-success">' + HF.icon('shield', 13) + ' Clean</span>'
        : isSlipped
        ? '<span class="pill pill-danger">Slipped</span>'
        : '';
    } else if (isFrozen) {
      rightControlHtml = '<span class="pill pill-freeze">' + HF.icon('snowflake', 13) + ' Frozen</span>';
    }

    let bodyControlHtml = '';
    if (habit.type === 'measurable') {
      bodyControlHtml =
        '<div class="habit-progress-wrap">' +
          '<div class="habit-progress-bar"><div class="habit-progress-fill" style="width:' + pct + '%"></div></div>' +
          '<div class="habit-controls-row">' +
            '<div class="stepper">' +
              '<button type="button" class="stepper-btn" data-act="step" data-delta="-1" data-hid="' + esc(habit.id) + '" aria-label="Decrease">-</button>' +
              '<span class="stepper-val">' + esc(val) + ' / ' + esc(habit.targetValue) + ' ' + esc(habit.unit) + '</span>' +
              '<button type="button" class="stepper-btn" data-act="step" data-delta="1" data-hid="' + esc(habit.id) + '" aria-label="Increase">+</button>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:6px">' +
              (!complete
                ? '<button type="button" class="btn btn-secondary btn-xs" data-act="fill-target" data-hid="' + esc(habit.id) + '">Done (' + esc(habit.targetValue) + ')</button>'
                : '<span class="pill pill-success">' + HF.icon('check', 12) + ' Goal hit</span>') +
            '</div>' +
          '</div>' +
        '</div>';
    } else if (habit.type === 'timer') {
      const snap = HF.Timer.getSnapshot();
      const isRunningThis = snap.habitId === habit.id && snap.running;
      bodyControlHtml =
        '<div class="habit-progress-wrap">' +
          '<div class="habit-progress-bar"><div class="habit-progress-fill" style="width:' + pct + '%"></div></div>' +
          '<div class="habit-controls-row">' +
            '<span style="font-size:12.5px;font-weight:650;color:var(--text-secondary)">' + esc(val) + ' / ' + esc(habit.targetValue) + ' mins</span>' +
            '<div style="display:flex;align-items:center;gap:6px">' +
              '<button type="button" class="btn ' + (isRunningThis ? 'btn-success' : 'btn-primary') + ' btn-xs" data-act="open-timer" data-hid="' + esc(habit.id) + '">' +
                HF.icon(isRunningThis ? 'pause' : 'play', 12) + ' ' + (isRunningThis ? 'Active' : (val > 0 && !complete ? 'Resume' : 'Start Timer')) +
              '</button>' +
              '<button type="button" class="btn btn-secondary btn-xs" data-act="add-mins" data-delta="15" data-hid="' + esc(habit.id) + '">+15m</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else if (habit.type === 'quit') {
      bodyControlHtml =
        '<div class="quit-actions">' +
          '<button type="button" class="btn ' + (complete ? 'btn-success' : 'btn-secondary') + ' btn-xs" data-act="quit-clean" data-hid="' + esc(habit.id) + '">' +
            HF.icon('shield', 13) + ' ' + (complete ? 'Stayed Clean ✓' : 'Stayed Clean') +
          '</button>' +
          '<button type="button" class="btn ' + (isSlipped ? 'btn-danger' : 'btn-ghost') + ' btn-xs" data-act="quit-slip" data-hid="' + esc(habit.id) + '">' +
            'Log Slip' +
          '</button>' +
          '<span style="font-size:12px;color:var(--text-muted);margin-left:auto">Best: <strong>' + streak.bestStreak + 'd</strong></span>' +
        '</div>';
    }

    const notePreview = entry?.note || entry?.mood
      ? '<span class="habit-note-preview">' + (entry.mood ? esc(entry.mood) + ' ' : '') + esc(entry.note || 'Reflection added') + '</span>'
      : '<span class="habit-note-preview" style="color:var(--text-faint)">' +
          (habit.reminder?.enabled ? HF.icon('bell', 12) + ' ' + esc(HF.formatTime12(habit.reminder.time)) : esc(HF.formatFrequencyLabel(habit.frequency))) +
        '</span>';

    return (
      '<article class="' + cardClasses + '" style="--habit-color:' + esc(habit.color) + '" data-card-hid="' + esc(habit.id) + '">' +
        '<div class="habit-top">' +
          '<div class="habit-identity">' +
            '<div class="habit-icon">' + esc(habit.icon) + '</div>' +
            '<div class="habit-info">' +
              '<div class="habit-name">' +
                '<span class="habit-name-text">' + esc(habit.name) + '</span>' +
              '</div>' +
              '<div class="habit-meta">' +
                '<span class="pill pill-cat" style="--pill-color:' + esc(HF.Schema.getCategoryColor(habit.category)) + '">' + esc(habit.category) + '</span>' +
                '<span class="pill pill-streak">' + HF.icon('flame', 12) + ' ' + esc(streakLabel) + '</span>' +
                (isFrozen && habit.type !== 'boolean' ? '<span class="pill pill-freeze">Frozen</span>' : '') +
                (isSkipped ? '<span class="pill">Skipped</span>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          rightControlHtml +
        '</div>' +
        bodyControlHtml +
        '<div class="habit-footer">' +
          notePreview +
          '<div class="habit-actions">' +
            (!complete && !isFrozen
              ? '<button type="button" class="btn-icon sm" data-act="freeze" data-hid="' + esc(habit.id) + '" title="Use Streak Freeze">' + HF.icon('snowflake', 15) + '</button>'
              : isFrozen
              ? '<button type="button" class="btn-icon sm active-freeze" data-act="unfreeze" data-hid="' + esc(habit.id) + '" title="Remove Streak Freeze">' + HF.icon('snowflake', 15) + '</button>'
              : '') +
            (!complete && !isFrozen && habit.type !== 'quit'
              ? '<button type="button" class="btn-icon sm" data-act="skip" data-hid="' + esc(habit.id) + '" title="' + (isSkipped ? 'Undo skip' : 'Skip today') + '">' + HF.icon('skip', 14) + '</button>'
              : '') +
            '<button type="button" class="btn-icon sm' + (entry?.note || entry?.mood ? ' has-note' : '') + '" data-act="reflect" data-hid="' + esc(habit.id) + '" title="Add note or mood">' + HF.icon('note', 15) + '</button>' +
            '<button type="button" class="btn-icon sm" data-act="edit-habit" data-hid="' + esc(habit.id) + '" title="Edit habit">' + HF.icon('edit', 14) + '</button>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function renderTaskRow(task, today) {
    const prioColor = task.priority === 'high' ? 'pill-danger' : task.priority === 'medium' ? 'pill-warning' : 'pill-success';
    const isOverdue = !task.completed && task.dueDate && task.dueDate < today;
    const subDone = task.subtasks.filter((s) => s.completed).length;
    const hasSubs = task.subtasks.length > 0;
    const expanded = viewState.expandedTasks.has(task.id) || hasSubs;

    return (
      '<div class="task-card' + (task.completed ? ' is-done' : '') + '">' +
        '<div class="task-row">' +
          '<button type="button" class="task-check' + (task.completed ? ' checked' : '') + '" data-tact="toggle-task" data-tid="' + esc(task.id) + '" aria-label="Complete task">' +
            HF.icon('check', 14) +
          '</button>' +
          '<div class="task-body">' +
            '<div class="task-title">' + esc(task.title) + '</div>' +
            (task.notes ? '<div class="task-notes">' + esc(task.notes) + '</div>' : '') +
            '<div class="task-meta">' +
              '<span class="pill ' + prioColor + '">' + esc(task.priority.charAt(0).toUpperCase() + task.priority.slice(1)) + '</span>' +
              '<span class="pill pill-cat" style="--pill-color:' + esc(HF.Schema.getCategoryColor(task.category)) + '">' + esc(task.category) + '</span>' +
              (task.dueDate
                ? '<span class="pill' + (isOverdue ? ' pill-danger' : '') + '">' + esc(HF.formatRelativeDate(task.dueDate, today)) + '</span>'
                : '') +
              (task.recurrence && task.recurrence !== 'none'
                ? '<span class="pill pill-accent">' + HF.icon('repeat', 11) + ' ' + esc(task.recurrence) + '</span>'
                : '') +
              (task.reminder?.enabled
                ? '<span class="pill pill-accent">' + HF.icon('bell', 11) + ' ' + esc(HF.formatTime12(task.reminder.time)) + '</span>'
                : '') +
              (hasSubs ? '<span class="pill">' + subDone + '/' + task.subtasks.length + ' subtasks</span>' : '') +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:2px">' +
            '<button type="button" class="btn-icon sm" data-tact="edit-task" data-tid="' + esc(task.id) + '" title="Edit task">' + HF.icon('edit', 14) + '</button>' +
            '<button type="button" class="btn-icon sm" data-tact="del-task" data-tid="' + esc(task.id) + '" title="Delete task">' + HF.icon('trash', 14) + '</button>' +
          '</div>' +
        '</div>' +
        (expanded && hasSubs
          ? '<div class="subtask-list">' +
              task.subtasks.map((s) =>
                '<div class="subtask-item' + (s.completed ? ' done' : '') + '">' +
                  '<button type="button" class="subtask-check' + (s.completed ? ' checked' : '') + '" data-tact="toggle-sub" data-tid="' + esc(task.id) + '" data-sid="' + esc(s.id) + '">' +
                    HF.icon('check', 11) +
                  '</button>' +
                  '<span class="subtask-label">' + esc(s.title) + '</span>' +
                '</div>'
              ).join('') +
            '</div>'
          : '') +
      '</div>'
    );
  }

  function render(container, state) {
    const today = HF.todayStr();
    // Midnight rollover fix: advance selectedDate automatically if user was viewing "today"
    if (today !== lastToday) {
      if (viewState.selectedDate === lastToday) {
        viewState.selectedDate = today;
      }
      lastToday = today;
    }

    const dStr = viewState.selectedDate;
    const isToday = dStr === today;
    const activeFilterCount = countActiveFilters();
    const firstName = (state.profile?.name || '').trim().split(/\s+/)[0];
    const greetingText = isToday
      ? HF.formatGreeting() + (firstName ? ', ' + firstName : '') + '!'
      : 'Reviewing ' + HF.formatDateDisplay(dStr, 'short');

    const scheduledHabits = state.habits
      .filter((h) => !h.archived && HF.Streaks.isHabitScheduledOnDate(h, dStr, state.settings))
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    // Calculate hero ring stats across scheduled habits (exclude frozen from denominator)
    const dayStats = HF.Analytics.getDayStats(state, dStr);
    const ringPct = dayStats.rate;
    const ringR = 30;
    const ringC = 2 * Math.PI * ringR;
    const ringOffset = ringC * (1 - ringPct / 100);

    // Apply search + filters
    const q = viewState.search.trim().toLowerCase();
    const filteredHabits = scheduledHabits.filter((h) => {
      const entry = state.logs[dStr]?.[h.id];
      if (q && !(h.name.toLowerCase().includes(q) || h.description.toLowerCase().includes(q) || h.category.toLowerCase().includes(q))) {
        return false;
      }
      if (viewState.category !== 'all' && h.category !== viewState.category) return false;
      if (viewState.timeOfDay !== 'all' && h.timeOfDay !== viewState.timeOfDay) return false;
      if (viewState.status !== 'all') {
        const key = getHabitStatusKey(h, entry);
        if (key !== viewState.status) return false;
      }
      return true;
    });

    // Today's tasks (overdue + due on selected date, respecting custom order)
    const todayTasks = state.tasks
      .filter((t) => {
        if (q && !t.title.toLowerCase().includes(q) && !t.notes.toLowerCase().includes(q)) return false;
        if (viewState.category !== 'all' && t.category !== viewState.category) return false;
        if (t.completed) return t.completedAt === dStr;
        return !t.dueDate || t.dueDate <= dStr;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (a.order || 0) - (b.order || 0);
      });

    const groupsHtml = HF.Schema.TIME_OF_DAY_GROUPS.map((g) => {
      const items = filteredHabits.filter((h) => h.timeOfDay === g.value);
      if (!items.length) return '';
      const doneInGroup = items.filter((h) => HF.Streaks.isLogComplete(h, state.logs[dStr]?.[h.id])).length;
      return (
        '<section class="routine-section">' +
          '<div class="section-head">' +
            '<h3 class="section-title"><span>' + g.icon + '</span> ' + esc(g.label) + ' <span style="font-weight:500;font-size:12px;color:var(--text-faint)">' + esc(g.range) + '</span></h3>' +
            '<span class="section-count">' + doneInGroup + ' / ' + items.length + ' done</span>' +
          '</div>' +
          '<div class="habits-grid">' +
            items.map((h) => renderHabitCard(h, state.logs[dStr]?.[h.id], state, dStr)).join('') +
          '</div>' +
        '</section>'
      );
    }).join('');

    const html =
      '<div class="page-container">' +
        '<section class="today-hero">' +
          '<div class="today-hero-top">' +
            '<div class="date-nav">' +
              '<button type="button" class="btn-icon sm" id="td-prev" aria-label="Previous day" style="width:24px;height:24px">' + HF.icon('chevLeft', 15) + '</button>' +
              '<span class="date-nav-label">' + (isToday ? 'Today · ' : '') + esc(HF.formatDateDisplay(dStr, 'shortYear')) + '</span>' +
              '<button type="button" class="btn-icon sm" id="td-next" aria-label="Next day" style="width:24px;height:24px"' + (dStr >= today ? ' disabled' : '') + '>' + HF.icon('chevRight', 15) + '</button>' +
            '</div>' +
            (!isToday ? '<button type="button" class="btn btn-secondary btn-xs" id="td-jump-today">Today</button>' : '') +
          '</div>' +
          '<div class="today-hero-main">' +
            '<div class="today-hero-left">' +
              '<h1 class="page-title">' + esc(greetingText) + '</h1>' +
              '<div class="hero-stats-row">' +
                '<span class="hero-chip">' + HF.icon('check', 13) + ' <strong>' + dayStats.completed + '/' + Math.max(0, dayStats.scheduled - dayStats.frozen) + '</strong> done</span>' +
                '<span class="hero-chip">' + HF.icon('snowflake', 13) + ' <strong>' + state.settings.streakFreezesAvailable + '</strong> freezes</span>' +
                (dayStats.frozen > 0 ? '<span class="hero-chip" style="color:var(--freeze)"><strong>' + dayStats.frozen + '</strong> frozen</span>' : '') +
              '</div>' +
            '</div>' +
            '<div class="ring-box">' +
              '<svg class="ring-svg" width="74" height="74" viewBox="0 0 74 74">' +
                '<defs><linearGradient id="hfRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
                  '<stop offset="0%" stop-color="var(--accent)"/>' +
                  '<stop offset="100%" stop-color="var(--gold)"/>' +
                '</linearGradient></defs>' +
                '<circle class="ring-track" cx="37" cy="37" r="' + ringR + '"/>' +
                '<circle class="ring-progress" cx="37" cy="37" r="' + ringR + '" stroke-dasharray="' + ringC.toFixed(1) + '" stroke-dashoffset="' + ringOffset.toFixed(1) + '"/>' +
              '</svg>' +
              '<div class="ring-center">' +
                '<span class="ring-pct">' + ringPct + '%</span>' +
                '<span class="ring-sub">TODAY</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="today-hero-actions">' +
            '<button type="button" class="btn btn-primary btn-xs" id="td-new-habit" style="padding:7px 12px">' + HF.icon('plus', 14) + ' New Habit</button>' +
            '<button type="button" class="btn btn-secondary btn-xs" id="td-new-task" style="padding:7px 12px">' + HF.icon('plus', 14) + ' New Task</button>' +
          '</div>' +
        '</section>' +

        '<div class="filter-compact-bar">' +
          '<div class="search-wrap">' +
            HF.icon('search', 15) +
            '<input type="search" id="td-search" class="search-input" placeholder="Search habits & tasks..." value="' + esc(viewState.search) + '">' +
          '</div>' +
          '<button type="button" class="btn-filter' + (activeFilterCount > 0 ? ' has-active' : '') + (viewState.filtersOpen ? ' is-open' : '') + '" id="td-filter-toggle">' +
            HF.icon('filter', 14) +
            '<span>Filter</span>' +
            (activeFilterCount > 0 ? '<span class="filter-count-badge">' + activeFilterCount + '</span>' : '') +
          '</button>' +
        '</div>' +

        (viewState.filtersOpen
          ? '<div class="filter-drawer">' +
              '<select id="td-filter-cat" class="select-input" aria-label="Filter by category">' +
                '<option value="all">All Categories</option>' +
                (state.categories || HF.Schema.DEFAULT_CATEGORIES).map((c) =>
                  '<option value="' + esc(c.name) + '"' + (viewState.category === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>'
                ).join('') +
              '</select>' +
              '<select id="td-filter-tod" class="select-input" aria-label="Filter by time of day">' +
                '<option value="all">All Times</option>' +
                HF.Schema.TIME_OF_DAY_GROUPS.map((g) =>
                  '<option value="' + g.value + '"' + (viewState.timeOfDay === g.value ? ' selected' : '') + '>' + g.icon + ' ' + g.label + '</option>'
                ).join('') +
              '</select>' +
              '<select id="td-filter-status" class="select-input" aria-label="Filter by status">' +
                '<option value="all"' + (viewState.status === 'all' ? ' selected' : '') + '>All Statuses</option>' +
                '<option value="pending"' + (viewState.status === 'pending' ? ' selected' : '') + '>Pending</option>' +
                '<option value="completed"' + (viewState.status === 'completed' ? ' selected' : '') + '>Completed</option>' +
                '<option value="skipped"' + (viewState.status === 'skipped' ? ' selected' : '') + '>Skipped</option>' +
                '<option value="frozen"' + (viewState.status === 'frozen' ? ' selected' : '') + '>Frozen</option>' +
              '</select>' +
              (activeFilterCount > 0
                ? '<button type="button" class="btn btn-ghost btn-xs" id="td-reset-drawer">Clear</button>'
                : '') +
            '</div>'
          : '') +

        (groupsHtml ||
          (scheduledHabits.length === 0 && !q && activeFilterCount === 0
            ? '<div class="empty-state">' +
                '<div class="empty-state-icon">🌱</div>' +
                '<div class="empty-state-title">Ready to build your rhythm?</div>' +
                '<p>Start by adding your first daily habit.</p>' +
                '<button type="button" class="btn btn-primary btn-sm" id="td-empty-add">' + HF.icon('plus', 15) + ' Add First Habit</button>' +
              '</div>'
            : '<div class="empty-state">' +
                '<div class="empty-state-icon">🌿</div>' +
                '<div class="empty-state-title">No habits match</div>' +
                '<button type="button" class="btn btn-primary btn-sm" id="td-clear-filters">Reset Filters</button>' +
              '</div>')) +

        '<section class="card">' +
          '<div class="card-header">' +
            '<h2 class="card-title">Tasks</h2>' +
            '<span class="pill">' + todayTasks.filter((t) => !t.completed).length + ' open</span>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:10px">' +
            (todayTasks.length
              ? todayTasks.map((t) => renderTaskRow(t, today)).join('')
              : '<p style="font-size:13px;color:var(--text-muted);padding:8px 0">All clear! Add a task below.</p>') +
            '<div class="inline-add-row" style="margin-top:6px">' +
              '<input type="text" id="td-quick-task" class="inline-input" placeholder="Quick add a task due ' + (isToday ? 'today' : HF.formatDateDisplay(dStr, 'short')) + '...">' +
              '<button type="button" class="btn btn-primary btn-sm" id="td-quick-task-btn">Add</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.innerHTML = html;

    // ── Bindings ───────────────────────────────────────────────────────
    container.querySelector('#td-prev').addEventListener('click', () => {
      viewState.selectedDate = HF.addDays(viewState.selectedDate, -1);
      render(container, HF.Store.getState());
    });
    const nextBtn = container.querySelector('#td-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (viewState.selectedDate < today) {
          viewState.selectedDate = HF.addDays(viewState.selectedDate, 1);
          render(container, HF.Store.getState());
        }
      });
    }
    const jumpToday = container.querySelector('#td-jump-today');
    if (jumpToday) {
      jumpToday.addEventListener('click', () => {
        viewState.selectedDate = today;
        render(container, HF.Store.getState());
      });
    }

    container.querySelector('#td-new-habit').addEventListener('click', () => HF.UI.openHabitModal());
    container.querySelector('#td-new-task').addEventListener('click', () => HF.UI.openTaskModal());

    const emptyAddBtn = container.querySelector('#td-empty-add');
    if (emptyAddBtn) {
      emptyAddBtn.addEventListener('click', () => HF.UI.openHabitModal());
    }
    const clearBtn = container.querySelector('#td-clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        viewState.search = '';
        viewState.category = 'all';
        viewState.timeOfDay = 'all';
        viewState.status = 'all';
        render(container, HF.Store.getState());
      });
    }

    container.querySelector('#td-filter-toggle').addEventListener('click', () => {
      viewState.filtersOpen = !viewState.filtersOpen;
      render(container, HF.Store.getState());
    });

    const resetDrawer = container.querySelector('#td-reset-drawer');
    if (resetDrawer) {
      resetDrawer.addEventListener('click', () => {
        viewState.category = 'all';
        viewState.timeOfDay = 'all';
        viewState.status = 'all';
        render(container, HF.Store.getState());
      });
    }

    const searchEl = container.querySelector('#td-search');
    searchEl.addEventListener('input', () => {
      const pos = searchEl.selectionStart;
      viewState.search = searchEl.value;
      render(container, HF.Store.getState());
      const newEl = container.querySelector('#td-search');
      if (newEl) {
        newEl.focus();
        try { newEl.setSelectionRange(pos, pos); } catch (_e) {}
      }
    });
    const catEl = container.querySelector('#td-filter-cat');
    if (catEl) {
      catEl.addEventListener('change', (e) => {
        viewState.category = e.target.value;
        render(container, HF.Store.getState());
      });
    }
    const todEl = container.querySelector('#td-filter-tod');
    if (todEl) {
      todEl.addEventListener('change', (e) => {
        viewState.timeOfDay = e.target.value;
        render(container, HF.Store.getState());
      });
    }
    const stEl = container.querySelector('#td-filter-status');
    if (stEl) {
      stEl.addEventListener('change', (e) => {
        viewState.status = e.target.value;
        render(container, HF.Store.getState());
      });
    }

    // Habit card actions
    container.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-act');
        const hid = btn.getAttribute('data-hid');
        const curState = HF.Store.getState();
        const habit = curState.habits.find((h) => h.id === hid);
        if (!habit) return;
        const entry = curState.logs[dStr]?.[hid];

        if (act === 'toggle-bool') {
          const res = HF.Store.toggleBooleanHabit(hid, dStr);
          if (res.completed) {
            HF.UI.burstAt(btn, habit.color);
          }
        } else if (act === 'step') {
          const delta = Number(btn.getAttribute('data-delta')) || 0;
          const next = Math.max(0, (Number(entry?.value) || 0) + delta);
          const wasComplete = HF.Streaks.isLogComplete(habit, entry);
          HF.Store.logHabit(hid, dStr, { value: next });
          if (!wasComplete && next >= habit.targetValue) {
            HF.UI.burstAt(btn, habit.color);
            HF.UI.toast(habit.icon + ' ' + habit.name + ' goal reached!', 'success');
          }
        } else if (act === 'fill-target') {
          HF.Store.logHabit(hid, dStr, { value: habit.targetValue, status: 'completed' });
          HF.UI.burstAt(btn, habit.color);
        } else if (act === 'add-mins') {
          const delta = Number(btn.getAttribute('data-delta')) || 15;
          const next = (Number(entry?.value) || 0) + delta;
          const wasComplete = HF.Streaks.isLogComplete(habit, entry);
          HF.Store.logHabit(hid, dStr, { value: next });
          if (!wasComplete && next >= habit.targetValue) {
            HF.UI.burstAt(btn, habit.color);
          }
          HF.UI.toast('Added +' + delta + ' mins to ' + habit.name, 'success');
        } else if (act === 'open-timer') {
          HF.UI.openTimerModal(habit);
        } else if (act === 'quit-clean') {
          if (entry?.status === 'completed') {
            HF.Store.logHabit(hid, dStr, null);
          } else {
            HF.Store.logHabit(hid, dStr, { status: 'completed', value: 1 });
            HF.UI.burstAt(btn, '#10b981');
          }
        } else if (act === 'quit-slip') {
          if (entry?.status === 'slipped') {
            HF.Store.logHabit(hid, dStr, null);
            HF.UI.toast('Slip removed.', 'info');
          } else {
            HF.Store.logHabit(hid, dStr, { status: 'slipped', value: 0 });
            HF.UI.toast('Logged slip — tomorrow is a fresh start.', 'info');
          }
        } else if (act === 'freeze') {
          const res = HF.Store.applyStreakFreeze(hid, dStr);
          if (res.ok) HF.UI.toast('❄️ Streak Freeze applied to ' + habit.name, 'info');
          else HF.UI.toast(res.error, 'warning');
        } else if (act === 'unfreeze') {
          HF.Store.removeStreakFreeze(hid, dStr);
          HF.UI.toast('Streak Freeze refunded.', 'info');
        } else if (act === 'skip') {
          if (entry?.status === 'skipped') HF.Store.logHabit(hid, dStr, null);
          else HF.Store.logHabit(hid, dStr, { status: 'skipped', value: 0 });
        } else if (act === 'reflect') {
          HF.UI.openReflectionModal(hid, dStr);
        } else if (act === 'edit-habit') {
          HF.UI.openHabitModal(habit);
        }
      });
    });

    // Task actions
    container.querySelectorAll('[data-tact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-tact');
        const tid = btn.getAttribute('data-tid');
        const curState = HF.Store.getState();
        const task = curState.tasks.find((t) => t.id === tid);
        if (!task) return;

        if (act === 'toggle-task') {
          const res = HF.Store.toggleTask(tid);
          if (res && res.recurredTo) {
            HF.UI.burstAt(btn, '#6366f1');
            HF.UI.toast('Recurring task rescheduled for ' + HF.formatDateDisplay(res.recurredTo, 'shortYear') + '.', 'success');
          } else if (res && res.task.completed) {
            HF.UI.burstAt(btn, '#6366f1');
          }
        } else if (act === 'toggle-sub') {
          HF.Store.toggleSubtask(tid, btn.getAttribute('data-sid'));
        } else if (act === 'edit-task') {
          HF.UI.openTaskModal(task);
        } else if (act === 'del-task') {
          HF.UI.confirmDialog('Delete Task', 'Delete "' + task.title + '"?', 'Delete', () => {
            HF.Store.deleteTask(tid);
            HF.UI.toast('Task deleted.', 'info');
          }, true);
        }
      });
    });

    // Quick add task
    const addQuickTask = () => {
      const inp = container.querySelector('#td-quick-task');
      const title = inp.value.trim();
      if (!title) return;
      HF.Store.addTask({ title, dueDate: dStr, priority: 'medium', category: 'Productivity' });
      HF.UI.toast('Task added.', 'success');
    };
    container.querySelector('#td-quick-task-btn').addEventListener('click', addQuickTask);
    container.querySelector('#td-quick-task').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addQuickTask();
    });
  }

  HF.TodayView = { render };
})(window);
