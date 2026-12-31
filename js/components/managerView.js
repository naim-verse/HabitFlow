/**
 * Chhondo (ছন্দ) — Habits & Tasks Manager View
 * Clean, zero-overlap stacked cards with collapsible filters and inline subtask editing.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  const viewState = {
    tab: 'habits', // 'habits' | 'tasks'
    habitType: 'all',
    habitCategory: 'all',
    showArchived: false,
    taskStatus: 'active', // 'active' | 'completed' | 'all'
    taskPriority: 'all',
    taskSort: 'custom', // 'custom' | 'dueDate' | 'priority'
    filtersOpen: false,
    search: '',
  };

  function countHabitFilters() {
    let n = 0;
    if (viewState.habitType !== 'all') n++;
    if (viewState.habitCategory !== 'all') n++;
    if (viewState.showArchived) n++;
    return n;
  }

  function countTaskFilters() {
    let n = 0;
    if (viewState.taskStatus !== 'active') n++;
    if (viewState.taskPriority !== 'all') n++;
    if (viewState.taskSort !== 'custom') n++;
    return n;
  }

  function renderHabitsPanel(state) {
    const today = HF.todayStr();
    const q = viewState.search.trim().toLowerCase();
    const filterCount = countHabitFilters();
    const items = state.habits
      .filter((h) => (viewState.showArchived ? true : !h.archived))
      .filter((h) => (viewState.habitType === 'all' ? true : h.type === viewState.habitType))
      .filter((h) => (viewState.habitCategory === 'all' ? true : h.category === viewState.habitCategory))
      .filter((h) => (!q ? true : h.name.toLowerCase().includes(q) || h.category.toLowerCase().includes(q)))
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    const listHtml = items.length
      ? items.map((h) => {
          const st = HF.Streaks.computeHabitStreaks(h, state.logs, state.settings, today);
          const typeLabel = HF.Schema.HABIT_TYPES.find((t) => t.value === h.type)?.label || h.type;
          const tod = HF.Schema.TIME_OF_DAY_GROUPS.find((g) => g.value === h.timeOfDay);
          const unitSuffix = st.streakUnit === 'day' ? 'd' : st.streakUnit;
          return (
            '<div class="manager-item' + (h.archived ? ' archived' : '') + '" style="--habit-color:' + esc(h.color) + '">' +
              '<div class="manager-item-top">' +
                '<div class="manager-item-identity">' +
                  '<div class="habit-icon" style="--habit-color:' + esc(h.color) + '">' + esc(h.icon) + '</div>' +
                  '<div class="manager-item-title-wrap">' +
                    '<div class="manager-item-name">' +
                      '<span>' + esc(h.name) + '</span>' +
                      (h.archived ? '<span class="pill">Archived</span>' : '') +
                    '</div>' +
                    (h.description ? '<div class="manager-item-desc">' + esc(h.description) + '</div>' : '') +
                  '</div>' +
                '</div>' +
                '<div class="manager-item-actions">' +
                  '<button type="button" class="btn-icon sm" data-mact="edit-habit" data-id="' + esc(h.id) + '" title="Edit">' + HF.icon('edit', 15) + '</button>' +
                  '<button type="button" class="btn-icon sm" data-mact="archive-habit" data-id="' + esc(h.id) + '" title="' + (h.archived ? 'Restore' : 'Archive') + '">' + HF.icon('archive', 15) + '</button>' +
                  '<button type="button" class="btn-icon sm" data-mact="del-habit" data-id="' + esc(h.id) + '" title="Delete">' + HF.icon('trash', 15) + '</button>' +
                '</div>' +
              '</div>' +
              '<div class="manager-item-tags">' +
                '<span class="pill pill-cat" style="--pill-color:' + esc(HF.Schema.getCategoryColor(h.category)) + '">' + esc(h.category) + '</span>' +
                '<span class="pill">' + esc(typeLabel) + (h.type === 'measurable' || h.type === 'timer' ? ' · ' + h.targetValue + ' ' + esc(h.unit) : '') + '</span>' +
                '<span class="pill">' + esc(HF.formatFrequencyLabel(h.frequency)) + '</span>' +
                (tod ? '<span class="pill">' + tod.icon + ' ' + tod.label + '</span>' : '') +
                (h.reminder?.enabled ? '<span class="pill pill-accent">' + HF.icon('bell', 11) + ' ' + esc(HF.formatTime12(h.reminder.time)) + '</span>' : '') +
              '</div>' +
              '<div class="manager-item-footer">' +
                '<div class="manager-stats">' +
                  '<span>Current: <strong>' + st.currentStreak + unitSuffix + '</strong></span>' +
                  '<span>Best: <strong>' + st.bestStreak + unitSuffix + '</strong></span>' +
                  '<span>Total: <strong>' + st.totalCompletions + '</strong></span>' +
                '</div>' +
              '</div>' +
            '</div>'
          );
        }).join('')
      : '<div class="empty-state"><div class="empty-state-icon">🎯</div><div class="empty-state-title">No habits found</div><p>Adjust your filters or add a new habit.</p></div>';

    return (
      '<div class="filter-compact-bar">' +
        '<div class="search-wrap">' + HF.icon('search', 15) +
          '<input id="mg-search" class="search-input" type="search" placeholder="Search habits..." value="' + esc(viewState.search) + '">' +
        '</div>' +
        '<button type="button" class="btn-filter' + (filterCount > 0 ? ' has-active' : '') + (viewState.filtersOpen ? ' is-open' : '') + '" id="mg-filter-toggle">' +
          HF.icon('filter', 14) +
          '<span>Filter</span>' +
          (filterCount > 0 ? '<span class="filter-count-badge">' + filterCount + '</span>' : '') +
        '</button>' +
      '</div>' +
      (viewState.filtersOpen
        ? '<div class="filter-drawer">' +
            '<select id="mg-type" class="select-input">' +
              '<option value="all">All Types</option>' +
              HF.Schema.HABIT_TYPES.map((t) => '<option value="' + t.value + '"' + (viewState.habitType === t.value ? ' selected' : '') + '>' + t.label + '</option>').join('') +
            '</select>' +
            '<select id="mg-cat" class="select-input">' +
              '<option value="all">All Categories</option>' +
              (state.categories || HF.Schema.DEFAULT_CATEGORIES).map((c) => '<option value="' + esc(c.name) + '"' + (viewState.habitCategory === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') +
            '</select>' +
            '<label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--text-secondary);cursor:pointer;padding:2px 4px">' +
              '<input type="checkbox" id="mg-archived"' + (viewState.showArchived ? ' checked' : '') + '> Show archived' +
            '</label>' +
          '</div>'
        : '') +
      '<div style="display:flex;flex-direction:column;gap:10px">' + listHtml + '</div>'
    );
  }

  function renderTasksPanel(state) {
    const today = HF.todayStr();
    const q = viewState.search.trim().toLowerCase();
    const pRank = { high: 0, medium: 1, low: 2 };

    const items = state.tasks
      .filter((t) => {
        if (viewState.taskStatus === 'active' && t.completed) return false;
        if (viewState.taskStatus === 'completed' && !t.completed) return false;
        if (viewState.taskPriority !== 'all' && t.priority !== viewState.taskPriority) return false;
        if (q && !(t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q))) return false;
        return true;
      })
      .slice()
      .sort((a, b) => {
        if (viewState.taskSort === 'custom') {
          return (a.order || 0) - (b.order || 0);
        }
        if (viewState.taskSort === 'priority') {
          return (pRank[a.priority] ?? 1) - (pRank[b.priority] ?? 1);
        }
        const da = a.dueDate || '9999-12-31';
        const db = b.dueDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
        return (pRank[a.priority] ?? 1) - (pRank[b.priority] ?? 1);
      });

    const listHtml = items.length
      ? items.map((t) => {
          const prioClass = t.priority === 'high' ? 'pill-danger' : t.priority === 'medium' ? 'pill-warning' : 'pill-success';
          const isOverdue = !t.completed && t.dueDate && t.dueDate < today;
          return (
            '<div class="task-card' + (t.completed ? ' is-done' : '') + '">' +
              '<div class="task-row">' +
                '<button type="button" class="task-check' + (t.completed ? ' checked' : '') + '" data-mact="toggle-task" data-id="' + esc(t.id) + '">' + HF.icon('check', 14) + '</button>' +
                '<div class="task-body">' +
                  '<div class="task-title">' + esc(t.title) + '</div>' +
                  (t.notes ? '<div class="task-notes">' + esc(t.notes) + '</div>' : '') +
                  '<div class="task-meta">' +
                    '<span class="pill ' + prioClass + '">' + esc(t.priority.charAt(0).toUpperCase() + t.priority.slice(1)) + '</span>' +
                    '<span class="pill pill-cat" style="--pill-color:' + esc(HF.Schema.getCategoryColor(t.category)) + '">' + esc(t.category) + '</span>' +
                    '<span class="pill' + (isOverdue ? ' pill-danger' : '') + '">' + esc(t.dueDate ? HF.formatRelativeDate(t.dueDate, today) + ' (' + t.dueDate + ')' : 'No due date') + '</span>' +
                    (t.recurrence !== 'none' ? '<span class="pill pill-accent">' + HF.icon('repeat', 11) + ' ' + esc(t.recurrence) + '</span>' : '') +
                    (t.reminder?.enabled ? '<span class="pill pill-accent">' + HF.icon('bell', 11) + ' ' + esc(HF.formatTime12(t.reminder.time)) + '</span>' : '') +
                  '</div>' +
                '</div>' +
                '<div style="display:flex;gap:4px">' +
                  '<button type="button" class="btn-icon sm" data-mact="edit-task" data-id="' + esc(t.id) + '" title="Edit">' + HF.icon('edit', 15) + '</button>' +
                  '<button type="button" class="btn-icon sm" data-mact="del-task" data-id="' + esc(t.id) + '" title="Delete">' + HF.icon('trash', 15) + '</button>' +
                '</div>' +
              '</div>' +
              '<div class="subtask-list">' +
                t.subtasks.map((s) =>
                  '<div class="subtask-item' + (s.completed ? ' done' : '') + '">' +
                    '<button type="button" class="subtask-check' + (s.completed ? ' checked' : '') + '" data-mact="toggle-sub" data-id="' + esc(t.id) + '" data-sid="' + esc(s.id) + '">' + HF.icon('check', 11) + '</button>' +
                    '<span class="subtask-label" style="flex:1">' + esc(s.title) + '</span>' +
                    '<button type="button" class="btn-icon sm" data-mact="del-sub" data-id="' + esc(t.id) + '" data-sid="' + esc(s.id) + '" title="Delete subtask">' + HF.icon('x', 12) + '</button>' +
                  '</div>'
                ).join('') +
                '<div class="inline-add-row">' +
                  '<input class="inline-input" style="padding:5px 9px;font-size:12px" data-sub-input="' + esc(t.id) + '" placeholder="Add subtask...">' +
                  '<button type="button" class="btn btn-secondary btn-xs" data-mact="add-sub" data-id="' + esc(t.id) + '">Add</button>' +
                '</div>' +
              '</div>' +
            '</div>'
          );
        }).join('')
      : '<div class="empty-state"><div class="empty-state-icon">✅</div><div class="empty-state-title">No tasks match your filter</div><p>Create a new one-time or recurring task.</p></div>';

    const tFilterCount = countTaskFilters();
    return (
      '<div class="filter-compact-bar">' +
        '<div class="search-wrap">' + HF.icon('search', 15) +
          '<input id="mg-search" class="search-input" type="search" placeholder="Search tasks..." value="' + esc(viewState.search) + '">' +
        '</div>' +
        '<button type="button" class="btn-filter' + (tFilterCount > 0 ? ' has-active' : '') + (viewState.filtersOpen ? ' is-open' : '') + '" id="mg-filter-toggle">' +
          HF.icon('filter', 14) +
          '<span>Filter</span>' +
          (tFilterCount > 0 ? '<span class="filter-count-badge">' + tFilterCount + '</span>' : '') +
        '</button>' +
      '</div>' +
      (viewState.filtersOpen
        ? '<div class="filter-drawer">' +
            '<select id="mg-tstatus" class="select-input">' +
              '<option value="active"' + (viewState.taskStatus === 'active' ? ' selected' : '') + '>Active</option>' +
              '<option value="completed"' + (viewState.taskStatus === 'completed' ? ' selected' : '') + '>Completed</option>' +
              '<option value="all"' + (viewState.taskStatus === 'all' ? ' selected' : '') + '>All Tasks</option>' +
            '</select>' +
            '<select id="mg-tprio" class="select-input">' +
              '<option value="all">All Priorities</option>' +
              '<option value="high"' + (viewState.taskPriority === 'high' ? ' selected' : '') + '>High Priority</option>' +
              '<option value="medium"' + (viewState.taskPriority === 'medium' ? ' selected' : '') + '>Medium Priority</option>' +
              '<option value="low"' + (viewState.taskPriority === 'low' ? ' selected' : '') + '>Low Priority</option>' +
            '</select>' +
            '<select id="mg-tsort" class="select-input">' +
              '<option value="custom"' + (viewState.taskSort === 'custom' ? ' selected' : '') + '>Sort: Custom Order</option>' +
              '<option value="dueDate"' + (viewState.taskSort === 'dueDate' ? ' selected' : '') + '>Sort: Due Date</option>' +
              '<option value="priority"' + (viewState.taskSort === 'priority' ? ' selected' : '') + '>Sort: Priority</option>' +
            '</select>' +
          '</div>'
        : '') +
      '<div style="display:flex;flex-direction:column;gap:10px">' + listHtml + '</div>'
    );
  }

  function render(container, state) {
    const activeHabitsCount = state.habits.filter((h) => !h.archived).length;
    const openTasksCount = state.tasks.filter((t) => !t.completed).length;

    container.innerHTML =
      '<div class="page-container">' +
        '<div class="page-header" style="align-items:center">' +
          '<div class="segmented">' +
            '<button type="button" class="seg-btn' + (viewState.tab === 'habits' ? ' active' : '') + '" data-mg-tab="habits">Habits (' + activeHabitsCount + ')</button>' +
            '<button type="button" class="seg-btn' + (viewState.tab === 'tasks' ? ' active' : '') + '" data-mg-tab="tasks">Tasks (' + openTasksCount + ')</button>' +
          '</div>' +
          '<div style="display:flex;gap:6px;align-items:center">' +
            '<button type="button" class="btn btn-secondary btn-xs" id="mg-rearrange-btn" title="Rearrange order">' +
              HF.icon('reorder', 14) + ' Order' +
            '</button>' +
            '<button type="button" class="btn btn-primary btn-xs" id="mg-add-primary" style="padding:7px 12px">' +
              HF.icon('plus', 14) + ' ' + (viewState.tab === 'habits' ? 'New Habit' : 'New Task') +
            '</button>' +
          '</div>' +
        '</div>' +

        (viewState.tab === 'habits' ? renderHabitsPanel(state) : renderTasksPanel(state)) +
      '</div>';

    // Bindings
    container.querySelectorAll('[data-mg-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewState.tab = btn.getAttribute('data-mg-tab');
        viewState.search = '';
        render(container, HF.Store.getState());
      });
    });

    const fToggle = container.querySelector('#mg-filter-toggle');
    if (fToggle) {
      fToggle.addEventListener('click', () => {
        viewState.filtersOpen = !viewState.filtersOpen;
        render(container, HF.Store.getState());
      });
    }

    container.querySelector('#mg-rearrange-btn').addEventListener('click', () => {
      HF.App.navigate('settings');
      if (HF.SettingsView && HF.SettingsView.openSubpage) {
        HF.SettingsView.openSubpage('rearrange');
      }
    });

    container.querySelector('#mg-add-primary').addEventListener('click', () => {
      if (viewState.tab === 'habits') HF.UI.openHabitModal();
      else HF.UI.openTaskModal();
    });

    const searchEl = container.querySelector('#mg-search');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        const pos = searchEl.selectionStart;
        viewState.search = searchEl.value;
        render(container, HF.Store.getState());
        const next = container.querySelector('#mg-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_e) {}
        }
      });
    }

    const bindSel = (sel, key) => {
      const el = container.querySelector(sel);
      if (!el) return;
      el.addEventListener('change', () => {
        viewState[key] = el.type === 'checkbox' ? el.checked : el.value;
        render(container, HF.Store.getState());
      });
    };
    bindSel('#mg-type', 'habitType');
    bindSel('#mg-cat', 'habitCategory');
    bindSel('#mg-archived', 'showArchived');
    bindSel('#mg-tstatus', 'taskStatus');
    bindSel('#mg-tprio', 'taskPriority');
    bindSel('#mg-tsort', 'taskSort');

    container.querySelectorAll('[data-mact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-mact');
        const id = btn.getAttribute('data-id');
        const curState = HF.Store.getState();

        if (act === 'edit-habit') {
          const h = curState.habits.find((x) => x.id === id);
          if (h) HF.UI.openHabitModal(h);
        } else if (act === 'archive-habit') {
          const h = HF.Store.toggleArchiveHabit(id);
          if (h) HF.UI.toast(h.archived ? 'Habit archived.' : 'Habit restored.', 'info');
        } else if (act === 'del-habit') {
          const h = curState.habits.find((x) => x.id === id);
          if (!h) return;
          HF.UI.confirmDialog('Delete Habit', 'Permanently delete "' + h.name + '" and its history?', 'Delete', () => {
            HF.Store.deleteHabit(id);
            HF.UI.toast('Habit deleted.', 'info');
          }, true);
        } else if (act === 'toggle-task') {
          const res = HF.Store.toggleTask(id);
          if (res && res.recurredTo) {
            HF.UI.toast('Recurring task rescheduled for ' + HF.formatDateDisplay(res.recurredTo, 'shortYear') + '.', 'success');
          }
        } else if (act === 'edit-task') {
          const t = curState.tasks.find((x) => x.id === id);
          if (t) HF.UI.openTaskModal(t);
        } else if (act === 'del-task') {
          const t = curState.tasks.find((x) => x.id === id);
          if (!t) return;
          HF.UI.confirmDialog('Delete Task', 'Delete "' + t.title + '"?', 'Delete', () => {
            HF.Store.deleteTask(id);
            HF.UI.toast('Task deleted.', 'info');
          }, true);
        } else if (act === 'toggle-sub') {
          HF.Store.toggleSubtask(id, btn.getAttribute('data-sid'));
        } else if (act === 'del-sub') {
          HF.Store.deleteSubtask(id, btn.getAttribute('data-sid'));
        } else if (act === 'add-sub') {
          const inp = container.querySelector('[data-sub-input="' + id + '"]');
          if (inp && inp.value.trim()) {
            HF.Store.addSubtask(id, inp.value.trim());
          }
        }
      });
    });

    container.querySelectorAll('[data-sub-input]').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && inp.value.trim()) {
          HF.Store.addSubtask(inp.getAttribute('data-sub-input'), inp.value.trim());
        }
      });
    });
  }

  HF.ManagerView = {
    render,
    setTab: (t) => { viewState.tab = t; },
    getTab: () => viewState.tab,
  };
})(window);
