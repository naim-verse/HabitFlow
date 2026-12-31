/**
 * HabitFlow — Modals, Confirm Dialog, Toasts, Tooltip & Confetti Burst
 * Includes:
 *   - Habit Create/Edit Modal (all 4 types, frequency builder, reminders, rest days)
 *   - Task Create/Edit Modal (priority, due date, recurrence, subtasks)
 *   - Quick Reflection / Note Modal (mood emojis + textarea)
 *   - Timer Focus Modal (countdown / Pomodoro / stopwatch)
 *   - Retroactive Day Check-In Editor Modal (from Analytics Calendar)
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  let activeModalClose = null;
  let timerUnsub = null;

  function getModalRoot() {
    return document.getElementById('modal-root');
  }

  function closeModal() {
    if (timerUnsub) {
      timerUnsub();
      timerUnsub = null;
    }
    const root = getModalRoot();
    if (root) root.innerHTML = '';
    if (activeModalClose) {
      const fn = activeModalClose;
      activeModalClose = null;
      fn();
    }
  }

  function openModal(html, opts) {
    closeModal();
    const root = getModalRoot();
    const options = opts || {};
    const sizeClass = options.size ? ' ' + options.size : '';
    root.innerHTML =
      '<div class="modal-backdrop" id="hf-modal-backdrop">' +
        '<div class="modal-dialog' + sizeClass + '" role="dialog" aria-modal="true">' +
          html +
        '</div>' +
      '</div>';

    const backdrop = document.getElementById('hf-modal-backdrop');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    root.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', closeModal);
    });
    activeModalClose = options.onClose || null;
    return root;
  }

  // ── Toast Notifications ──────────────────────────────────────────────
  function toast(message, kind, opts) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const options = opts || {};
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.innerHTML =
      '<span class="toast-msg">' + esc(message) + '</span>' +
      (options.actionLabel
        ? '<button type="button" class="toast-action">' + esc(options.actionLabel) + '</button>'
        : '') +
      '<button type="button" class="btn-icon sm" aria-label="Dismiss">' + HF.icon('x', 14) + '</button>';

    const remove = () => {
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    const actionBtn = el.querySelector('.toast-action');
    if (actionBtn && options.onAction) {
      actionBtn.addEventListener('click', () => {
        options.onAction();
        remove();
      });
    }
    el.querySelector('.btn-icon').addEventListener('click', remove);
    container.appendChild(el);
    setTimeout(remove, options.duration || 3600);
  }

  // ── Confetti Particle Burst (respects gamification toggle) ───────────
  function burstAt(targetEl, color) {
    try {
      const settings = HF.Store.getState().settings;
      if (!settings.gamificationEnabled || !targetEl) return;
      const rect = targetEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const colors = [color || '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9'];
      const count = 12;

      for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'hf-burst-particle';
        p.style.left = cx + 'px';
        p.style.top = cy + 'px';
        p.style.background = colors[i % colors.length];
        document.body.appendChild(p);

        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = 28 + Math.random() * 34;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - 10;

        p.animate(
          [
            { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
            { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(0.2) rotate(180deg)', opacity: 0 },
          ],
          { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        ).onfinish = () => p.remove();
      }
    } catch (_err) {
      // Ignore if Web Animations API unavailable
    }
  }

  // ── Shared Hover Tooltip ─────────────────────────────────────────────
  let tooltipEl = null;
  function showTooltip(html, clientX, clientY) {
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'hf-tooltip';
      document.body.appendChild(tooltipEl);
    }
    tooltipEl.innerHTML = html;
    tooltipEl.style.left = Math.min(window.innerWidth - 90, Math.max(90, clientX)) + 'px';
    tooltipEl.style.top = clientY + 'px';
    tooltipEl.classList.add('visible');
  }
  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.remove('visible');
  }

  // ── Confirm Dialog ───────────────────────────────────────────────────
  function confirmDialog(title, message, confirmLabel, onConfirm, isDanger) {
    const root = openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title">' + esc(title) + '</h3>' +
        '<button class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body"><p style="color:var(--text-secondary)">' + esc(message) + '</p></div>' +
      '<div class="modal-footer">' +
        '<button class="btn btn-secondary" data-modal-close>Cancel</button>' +
        '<button class="btn ' + (isDanger ? 'btn-danger' : 'btn-primary') + '" id="hf-confirm-ok">' + esc(confirmLabel || 'Confirm') + '</button>' +
      '</div>',
      { size: 'narrow' }
    );
    root.querySelector('#hf-confirm-ok').addEventListener('click', () => {
      closeModal();
      onConfirm();
    });
  }

  // ── Habit Create / Edit Modal ────────────────────────────────────────
  function openHabitModal(existingHabit) {
    const S = HF.Schema;
    const cats = HF.Store.getState().categories || S.DEFAULT_CATEGORIES;
    const isEdit = Boolean(existingHabit);
    const draft = isEdit
      ? HF.deepClone(existingHabit)
      : S.createHabit({
          name: '',
          type: 'boolean',
          category: cats[0] ? cats[0].name : 'Health',
          icon: '✨',
          color: cats[0] ? cats[0].color : '#146337',
          timeOfDay: 'morning',
          frequency: { kind: 'daily' },
          targetValue: 8,
          unit: 'glasses',
          timerPreset: { mode: 'countdown', workMins: 25, breakMins: 5 },
          reminder: { enabled: false, time: '09:00' },
          restDays: [],
        });

    const renderForm = () => {
      const fKind = draft.frequency.kind;
      const days = draft.frequency.daysOfWeek || [1, 2, 3, 4, 5];
      const restDays = draft.restDays || [];

      const typeSpecificHtml =
        draft.type === 'measurable'
          ? '<div class="form-row">' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-target">Daily Target</label>' +
                '<input id="hab-target" class="form-input" type="number" min="1" max="10000" value="' + esc(draft.targetValue) + '">' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-unit">Unit</label>' +
                '<input id="hab-unit" class="form-input" type="text" placeholder="glasses, pages, km..." value="' + esc(draft.unit) + '">' +
              '</div>' +
            '</div>'
          : draft.type === 'timer'
          ? '<div class="form-row">' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-target">Target Duration (mins)</label>' +
                '<input id="hab-target" class="form-input" type="number" min="1" max="600" value="' + esc(draft.targetValue) + '">' +
              '</div>' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-tmode">Default Timer Mode</label>' +
                '<select id="hab-tmode" class="form-select">' +
                  '<option value="countdown"' + (draft.timerPreset.mode === 'countdown' ? ' selected' : '') + '>Countdown</option>' +
                  '<option value="pomodoro"' + (draft.timerPreset.mode === 'pomodoro' ? ' selected' : '') + '>Pomodoro</option>' +
                  '<option value="stopwatch"' + (draft.timerPreset.mode === 'stopwatch' ? ' selected' : '') + '>Stopwatch</option>' +
                '</select>' +
              '</div>' +
            '</div>' +
            (draft.timerPreset.mode === 'pomodoro'
              ? '<div class="form-row">' +
                  '<div class="form-group">' +
                    '<label class="form-label" for="hab-pwork">Work Interval (mins)</label>' +
                    '<input id="hab-pwork" class="form-input" type="number" min="1" max="120" value="' + esc(draft.timerPreset.workMins) + '">' +
                  '</div>' +
                  '<div class="form-group">' +
                    '<label class="form-label" for="hab-pbreak">Break Interval (mins)</label>' +
                    '<input id="hab-pbreak" class="form-input" type="number" min="1" max="60" value="' + esc(draft.timerPreset.breakMins) + '">' +
                  '</div>' +
                '</div>'
              : '')
          : '';

      const freqSpecificHtml =
        fKind === 'specific_days'
          ? '<div class="day-pills">' +
              [1, 2, 3, 4, 5, 6, 0].map((d) =>
                '<button type="button" class="day-pill' + (days.includes(d) ? ' selected' : '') + '" data-freq-day="' + d + '">' +
                  HF.DAYS_SHORT[d].slice(0, 2) +
                '</button>'
              ).join('') +
            '</div>'
          : fKind === 'times_per_week'
          ? '<div class="form-row">' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-tpp">Times per Week</label>' +
                '<input id="hab-tpp" class="form-input" type="number" min="1" max="7" value="' + esc(draft.frequency.targetPerPeriod || 3) + '">' +
              '</div><div></div>' +
            '</div>'
          : fKind === 'times_per_month'
          ? '<div class="form-row">' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-tpp">Times per Month</label>' +
                '<input id="hab-tpp" class="form-input" type="number" min="1" max="31" value="' + esc(draft.frequency.targetPerPeriod || 8) + '">' +
              '</div><div></div>' +
            '</div>'
          : fKind === 'interval'
          ? '<div class="form-row">' +
              '<div class="form-group">' +
                '<label class="form-label" for="hab-int">Repeat Every N Days</label>' +
                '<input id="hab-int" class="form-input" type="number" min="1" max="60" value="' + esc(draft.frequency.intervalDays || 2) + '">' +
              '</div><div></div>' +
            '</div>'
          : '';

      const html =
        '<div class="modal-header">' +
          '<h3 class="modal-title">' + (isEdit ? 'Edit Habit' : 'New Habit') + '</h3>' +
          '<button class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<div class="form-group">' +
            '<label class="form-label" for="hab-name">Habit Name *</label>' +
            '<input id="hab-name" class="form-input" type="text" placeholder="e.g., Morning Meditation, Read 20 pages..." value="' + esc(draft.name) + '" required>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="hab-desc">Description / Cue (optional)</label>' +
            '<input id="hab-desc" class="form-input" type="text" placeholder="Short motivation or trigger..." value="' + esc(draft.description) + '">' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label">Habit Type</label>' +
            '<div class="type-cards">' +
              S.HABIT_TYPES.map((t) =>
                '<button type="button" class="type-card' + (draft.type === t.value ? ' selected' : '') + '" data-hab-type="' + t.value + '">' +
                  '<div class="type-card-title">' + esc(t.label) + '</div>' +
                  '<div class="type-card-desc">' + esc(t.desc) + '</div>' +
                '</button>'
              ).join('') +
            '</div>' +
          '</div>' +
          typeSpecificHtml +
          '<div class="form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="hab-freq">Frequency</label>' +
              '<select id="hab-freq" class="form-select">' +
                '<option value="daily"' + (fKind === 'daily' ? ' selected' : '') + '>Daily</option>' +
                '<option value="specific_days"' + (fKind === 'specific_days' ? ' selected' : '') + '>Specific Days of Week</option>' +
                '<option value="times_per_week"' + (fKind === 'times_per_week' ? ' selected' : '') + '>X Times per Week</option>' +
                '<option value="times_per_month"' + (fKind === 'times_per_month' ? ' selected' : '') + '>X Times per Month</option>' +
                '<option value="interval"' + (fKind === 'interval' ? ' selected' : '') + '>Every N Days</option>' +
              '</select>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="hab-tod">Time of Day</label>' +
              '<select id="hab-tod" class="form-select">' +
                S.TIME_OF_DAY_GROUPS.map((g) =>
                  '<option value="' + g.value + '"' + (draft.timeOfDay === g.value ? ' selected' : '') + '>' + g.icon + ' ' + g.label + '</option>'
                ).join('') +
              '</select>' +
            '</div>' +
          '</div>' +
          freqSpecificHtml +
          '<div class="form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="hab-cat">Category</label>' +
              '<select id="hab-cat" class="form-select">' +
                (HF.Store.getState().categories || S.DEFAULT_CATEGORIES).map((c) =>
                  '<option value="' + esc(c.name) + '"' + (draft.category === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>'
                ).join('') +
              '</select>' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label">Reminder Time</label>' +
              '<div style="display:flex;align-items:center;gap:8px">' +
                '<label class="switch' + (draft.reminder.enabled ? ' checked' : '') + '" id="hab-rem-switch">' +
                  '<input type="checkbox" id="hab-rem-enabled"' + (draft.reminder.enabled ? ' checked' : '') + '>' +
                  '<span class="switch-knob"></span>' +
                '</label>' +
                '<input id="hab-rem-time" class="form-input" type="time" value="' + esc(draft.reminder.time) + '"' + (draft.reminder.enabled ? '' : ' disabled') + '>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label">Color</label>' +
            '<div class="swatch-row">' +
              S.COLOR_SWATCHES.map((c) =>
                '<button type="button" class="color-swatch' + (draft.color.toLowerCase() === c.toLowerCase() ? ' selected' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="Color ' + c + '"></button>'
              ).join('') +
            '</div>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label">Icon / Emoji</label>' +
            '<div class="emoji-grid">' +
              S.EMOJI_CHOICES.map((em) =>
                '<button type="button" class="emoji-btn' + (draft.icon === em ? ' selected' : '') + '" data-emoji="' + em + '">' + em + '</button>'
              ).join('') +
            '</div>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label">Habit Rest Days (won\'t break streak)</label>' +
            '<div class="day-pills">' +
              [1, 2, 3, 4, 5, 6, 0].map((d) =>
                '<button type="button" class="day-pill' + (restDays.includes(d) ? ' selected' : '') + '" data-rest-day="' + d + '">' +
                  HF.DAYS_SHORT[d].slice(0, 2) +
                '</button>'
              ).join('') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>' +
          '<button type="button" class="btn btn-primary" id="hab-save">' + (isEdit ? 'Save Changes' : 'Create Habit') + '</button>' +
        '</div>';

      const root = openModal(html, { size: 'wide' });

      const captureFields = () => {
        const nameEl = root.querySelector('#hab-name');
        const descEl = root.querySelector('#hab-desc');
        const todEl = root.querySelector('#hab-tod');
        const catEl = root.querySelector('#hab-cat');
        const remEnEl = root.querySelector('#hab-rem-enabled');
        const remTimeEl = root.querySelector('#hab-rem-time');
        const targetEl = root.querySelector('#hab-target');
        const unitEl = root.querySelector('#hab-unit');
        const tmodeEl = root.querySelector('#hab-tmode');
        const pworkEl = root.querySelector('#hab-pwork');
        const pbreakEl = root.querySelector('#hab-pbreak');
        const tppEl = root.querySelector('#hab-tpp');
        const intEl = root.querySelector('#hab-int');

        if (nameEl) draft.name = nameEl.value;
        if (descEl) draft.description = descEl.value;
        if (todEl) draft.timeOfDay = todEl.value;
        if (catEl) draft.category = catEl.value;
        if (remEnEl) draft.reminder.enabled = remEnEl.checked;
        if (remTimeEl) draft.reminder.time = remTimeEl.value || '09:00';
        if (targetEl) draft.targetValue = Math.max(1, Number(targetEl.value) || 1);
        if (unitEl) draft.unit = unitEl.value;
        if (tmodeEl) draft.timerPreset.mode = tmodeEl.value;
        if (pworkEl) draft.timerPreset.workMins = Math.max(1, Number(pworkEl.value) || 25);
        if (pbreakEl) draft.timerPreset.breakMins = Math.max(1, Number(pbreakEl.value) || 5);
        if (tppEl) draft.frequency.targetPerPeriod = Math.max(1, Number(tppEl.value) || 3);
        if (intEl) draft.frequency.intervalDays = Math.max(1, Number(intEl.value) || 2);
      };

      root.querySelectorAll('[data-hab-type]').forEach((btn) => {
        btn.addEventListener('click', () => {
          captureFields();
          draft.type = btn.getAttribute('data-hab-type');
          if (draft.type === 'timer' && (!draft.targetValue || draft.targetValue < 5)) draft.targetValue = 30;
          if (draft.type === 'measurable' && !draft.unit) draft.unit = 'times';
          renderForm();
        });
      });

      root.querySelector('#hab-freq').addEventListener('change', (e) => {
        captureFields();
        const kind = e.target.value;
        draft.frequency = { kind };
        if (kind === 'specific_days') draft.frequency.daysOfWeek = [1, 2, 3, 4, 5];
        if (kind === 'times_per_week') draft.frequency.targetPerPeriod = 3;
        if (kind === 'times_per_month') draft.frequency.targetPerPeriod = 8;
        if (kind === 'interval') draft.frequency.intervalDays = 2;
        renderForm();
      });

      const tmodeSel = root.querySelector('#hab-tmode');
      if (tmodeSel) {
        tmodeSel.addEventListener('change', () => {
          captureFields();
          renderForm();
        });
      }

      root.querySelectorAll('[data-freq-day]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = Number(btn.getAttribute('data-freq-day'));
          const arr = draft.frequency.daysOfWeek || [];
          const idx = arr.indexOf(d);
          if (idx >= 0 && arr.length > 1) arr.splice(idx, 1);
          else if (idx === -1) arr.push(d);
          draft.frequency.daysOfWeek = arr;
          btn.classList.toggle('selected', arr.includes(d));
        });
      });

      root.querySelectorAll('[data-rest-day]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = Number(btn.getAttribute('data-rest-day'));
          const arr = draft.restDays || [];
          const idx = arr.indexOf(d);
          if (idx >= 0) arr.splice(idx, 1);
          else arr.push(d);
          draft.restDays = arr;
          btn.classList.toggle('selected', arr.includes(d));
        });
      });

      root.querySelectorAll('[data-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.color = btn.getAttribute('data-color');
          root.querySelectorAll('[data-color]').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });

      root.querySelectorAll('[data-emoji]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.icon = btn.getAttribute('data-emoji');
          root.querySelectorAll('[data-emoji]').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });

      const remCheck = root.querySelector('#hab-rem-enabled');
      const remSwitch = root.querySelector('#hab-rem-switch');
      const remTime = root.querySelector('#hab-rem-time');
      remCheck.addEventListener('change', () => {
        remSwitch.classList.toggle('checked', remCheck.checked);
        remTime.disabled = !remCheck.checked;
      });

      root.querySelector('#hab-save').addEventListener('click', () => {
        captureFields();
        if (!draft.name.trim()) {
          toast('Please enter a habit name.', 'warning');
          root.querySelector('#hab-name').focus();
          return;
        }
        if (isEdit) {
          HF.Store.updateHabit(existingHabit.id, draft);
          toast('Habit updated.', 'success');
        } else {
          HF.Store.addHabit(draft);
          toast('Habit created! Let\'s build momentum.', 'success');
        }
        closeModal();
      });
    };

    renderForm();
  }

  // ── Task Create / Edit Modal ─────────────────────────────────────────
  function openTaskModal(existingTask) {
    const S = HF.Schema;
    const tCats = HF.Store.getState().categories || S.DEFAULT_CATEGORIES;
    const isEdit = Boolean(existingTask);
    const draft = isEdit
      ? HF.deepClone(existingTask)
      : S.createTask({
          title: '',
          notes: '',
          priority: 'medium',
          category: tCats[0] ? tCats[0].name : 'Productivity',
          dueDate: HF.todayStr(),
          recurrence: 'none',
          reminder: { enabled: false, time: '09:00' },
          subtasks: [],
        });

    const renderSubtasks = (root) => {
      const box = root.querySelector('#tsk-subtasks-box');
      if (!box) return;
      box.innerHTML = draft.subtasks
        .map((s, idx) =>
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<input class="inline-input" data-sub-idx="' + idx + '" value="' + esc(s.title) + '">' +
            '<button type="button" class="btn-icon sm" data-sub-del="' + idx + '" aria-label="Remove subtask">' + HF.icon('trash', 14) + '</button>' +
          '</div>'
        )
        .join('');
      box.querySelectorAll('[data-sub-idx]').forEach((inp) => {
        inp.addEventListener('input', () => {
          draft.subtasks[Number(inp.getAttribute('data-sub-idx'))].title = inp.value;
        });
      });
      box.querySelectorAll('[data-sub-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.subtasks.splice(Number(btn.getAttribute('data-sub-del')), 1);
          renderSubtasks(root);
        });
      });
    };

    const root = openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title">' + (isEdit ? 'Edit Task' : 'New Task') + '</h3>' +
        '<button class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="form-group">' +
          '<label class="form-label" for="tsk-title">Task Title *</label>' +
          '<input id="tsk-title" class="form-input" type="text" placeholder="What needs to get done?" value="' + esc(draft.title) + '">' +
        '</div>' +
        '<div class="form-group">' +
          '<label class="form-label" for="tsk-notes">Notes (optional)</label>' +
          '<textarea id="tsk-notes" class="form-textarea" placeholder="Extra details or links...">' + esc(draft.notes) + '</textarea>' +
        '</div>' +
        '<div class="form-row">' +
          '<div class="form-group">' +
            '<label class="form-label" for="tsk-prio">Priority</label>' +
            '<select id="tsk-prio" class="form-select">' +
              S.PRIORITY_OPTIONS.map((p) =>
                '<option value="' + p.value + '"' + (draft.priority === p.value ? ' selected' : '') + '>' + p.label + '</option>'
              ).join('') +
            '</select>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="tsk-cat">Category</label>' +
            '<select id="tsk-cat" class="form-select">' +
              (HF.Store.getState().categories || S.DEFAULT_CATEGORIES).map((c) =>
                '<option value="' + esc(c.name) + '"' + (draft.category === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>'
              ).join('') +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="form-row">' +
          '<div class="form-group">' +
            '<label class="form-label" for="tsk-due">Due Date</label>' +
            '<input id="tsk-due" class="form-input" type="date" value="' + esc(draft.dueDate) + '">' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="tsk-rec">Recurrence</label>' +
            '<select id="tsk-rec" class="form-select">' +
              S.RECURRENCE_OPTIONS.map((r) =>
                '<option value="' + r.value + '"' + (draft.recurrence === r.value ? ' selected' : '') + '>' + r.label + '</option>'
              ).join('') +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="form-group">' +
          '<label class="form-label">Reminder Notification</label>' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<label class="switch' + (draft.reminder?.enabled ? ' checked' : '') + '" id="tsk-rem-switch">' +
              '<input type="checkbox" id="tsk-rem-enabled"' + (draft.reminder?.enabled ? ' checked' : '') + '>' +
              '<span class="switch-knob"></span>' +
            '</label>' +
            '<input id="tsk-rem-time" class="form-input" type="time" value="' + esc(draft.reminder?.time || '09:00') + '"' + (draft.reminder?.enabled ? '' : ' disabled') + '>' +
          '</div>' +
        '</div>' +
        '<div class="form-group">' +
          '<label class="form-label">Subtasks</label>' +
          '<div id="tsk-subtasks-box" style="display:flex;flex-direction:column;gap:6px"></div>' +
          '<div class="inline-add-row">' +
            '<input id="tsk-new-sub" class="inline-input" type="text" placeholder="Add a subtask...">' +
            '<button type="button" class="btn btn-secondary btn-sm" id="tsk-add-sub">Add</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="tsk-save">' + (isEdit ? 'Save Changes' : 'Create Task') + '</button>' +
      '</div>'
    );

    renderSubtasks(root);

    const tskRemCheck = root.querySelector('#tsk-rem-enabled');
    const tskRemSwitch = root.querySelector('#tsk-rem-switch');
    const tskRemTime = root.querySelector('#tsk-rem-time');
    if (tskRemCheck && tskRemSwitch && tskRemTime) {
      tskRemCheck.addEventListener('change', () => {
        tskRemSwitch.classList.toggle('checked', tskRemCheck.checked);
        tskRemTime.disabled = !tskRemCheck.checked;
      });
    }

    const addSub = () => {
      const inp = root.querySelector('#tsk-new-sub');
      const val = inp.value.trim();
      if (!val) return;
      draft.subtasks.push({ id: HF.uid('sub'), title: val, completed: false });
      inp.value = '';
      renderSubtasks(root);
      inp.focus();
    };
    root.querySelector('#tsk-add-sub').addEventListener('click', addSub);
    root.querySelector('#tsk-new-sub').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addSub();
      }
    });

    root.querySelector('#tsk-save').addEventListener('click', () => {
      const title = root.querySelector('#tsk-title').value.trim();
      if (!title) {
        toast('Please enter a task title.', 'warning');
        root.querySelector('#tsk-title').focus();
        return;
      }
      const payload = {
        title,
        notes: root.querySelector('#tsk-notes').value,
        priority: root.querySelector('#tsk-prio').value,
        category: root.querySelector('#tsk-cat').value,
        dueDate: root.querySelector('#tsk-due').value,
        recurrence: root.querySelector('#tsk-rec').value,
        reminder: {
          enabled: Boolean(tskRemCheck && tskRemCheck.checked),
          time: (tskRemTime && tskRemTime.value) || '09:00',
        },
        subtasks: draft.subtasks.filter((s) => s.title.trim()),
      };
      if (isEdit) {
        HF.Store.updateTask(existingTask.id, payload);
        toast('Task updated.', 'success');
      } else {
        HF.Store.addTask(payload);
        toast('Task added.', 'success');
      }
      closeModal();
    });
  }

  // ── Quick Reflection / Note Modal ────────────────────────────────────
  function openReflectionModal(habitId, dateStr, onDone) {
    const state = HF.Store.getState();
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const entry = state.logs[dateStr]?.[habitId];
    let selectedMood = entry?.mood || '';

    const root = openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title">' + esc(habit.icon) + ' Reflection — ' + esc(habit.name) + '</h3>' +
        '<button class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div style="font-size:12.5px;color:var(--text-muted)">' + esc(HF.formatDateDisplay(dateStr, 'full')) + '</div>' +
        '<div class="form-group">' +
          '<label class="form-label">How did it feel?</label>' +
          '<div class="mood-row">' +
            HF.Schema.MOOD_CHOICES.map((m) =>
              '<button type="button" class="mood-btn' + (selectedMood === m.emoji ? ' selected' : '') + '" data-mood="' + m.emoji + '">' +
                '<span>' + m.emoji + '</span><span>' + m.label + '</span>' +
              '</button>'
            ).join('') +
          '</div>' +
        '</div>' +
        '<div class="form-group">' +
          '<label class="form-label" for="ref-note">Quick Note</label>' +
          '<textarea id="ref-note" class="form-textarea" placeholder="What went well, or what got in the way?">' + esc(entry?.note || '') + '</textarea>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="ref-save">Save Reflection</button>' +
      '</div>',
      { size: 'narrow', onClose: typeof onDone === 'function' ? onDone : undefined }
    );

    root.querySelectorAll('[data-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const em = btn.getAttribute('data-mood');
        selectedMood = selectedMood === em ? '' : em;
        root.querySelectorAll('[data-mood]').forEach((b) =>
          b.classList.toggle('selected', b.getAttribute('data-mood') === selectedMood)
        );
      });
    });

    root.querySelector('#ref-save').addEventListener('click', () => {
      const note = root.querySelector('#ref-note').value.trim();
      const status = entry?.status || 'pending';
      if (!note && !selectedMood && status === 'pending') {
        HF.Store.logHabit(habitId, dateStr, null);
      } else {
        HF.Store.logHabit(habitId, dateStr, { status, mood: selectedMood, note });
      }
      toast('Reflection saved.', 'success');
      closeModal();
    });
  }

  // ── Timer Focus Modal ────────────────────────────────────────────────
  function openTimerModal(habit) {
    const snap = HF.Timer.getSnapshot();
    if (habit && snap.habitId !== habit.id) {
      HF.Timer.configure(habit);
    }

    const r = 90;
    const circ = 2 * Math.PI * r;

    const root = openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title" id="tm-title"></h3>' +
        '<button class="btn-icon sm" data-modal-close aria-label="Minimize">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div style="display:flex;justify-content:center">' +
          '<div class="segmented" id="tm-modes">' +
            '<button type="button" class="seg-btn" data-mode="countdown">Countdown</button>' +
            '<button type="button" class="seg-btn" data-mode="pomodoro">Pomodoro</button>' +
            '<button type="button" class="seg-btn" data-mode="stopwatch">Stopwatch</button>' +
          '</div>' +
        '</div>' +
        '<div class="timer-display-wrap">' +
          '<div class="timer-ring-box">' +
            '<svg class="ring-svg" width="210" height="210" viewBox="0 0 210 210">' +
              '<circle cx="105" cy="105" r="' + r + '" fill="none" stroke="var(--border)" stroke-width="10"/>' +
              '<circle id="tm-ring" cx="105" cy="105" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="0" style="transition:stroke-dashoffset 0.35s linear"/>' +
            '</svg>' +
            '<div class="timer-ring-center">' +
              '<div class="timer-clock" id="tm-clock">00:00</div>' +
              '<div class="timer-phase" id="tm-phase">Ready</div>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:12.5px;color:var(--text-muted)" id="tm-logged-info"></div>' +
          '<div class="timer-controls">' +
            '<button type="button" class="btn btn-primary" id="tm-toggle"></button>' +
            '<button type="button" class="btn btn-secondary" id="tm-reset">' + HF.icon('reset', 15) + ' Reset</button>' +
            '<button type="button" class="btn btn-success" id="tm-log">' + HF.icon('check', 15) + ' Log Time</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer" style="justify-content:space-between">' +
        '<span style="font-size:12px;color:var(--text-muted)">Closing minimizes the timer in the corner.</span>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Minimize</button>' +
      '</div>',
      { size: 'narrow' }
    );

    const updateView = (t) => {
      const titleEl = root.querySelector('#tm-title');
      if (!titleEl) return;
      titleEl.textContent = t.habitIcon + ' ' + t.habitName;

      root.querySelectorAll('[data-mode]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-mode') === t.mode);
      });

      const clockSec = t.mode === 'stopwatch' ? t.elapsedSec : t.remainingSec;
      root.querySelector('#tm-clock').textContent = HF.formatDuration(clockSec);

      let phaseLabel = 'Focus';
      if (t.mode === 'pomodoro') {
        phaseLabel = t.phase === 'break' ? 'Break' : 'Focus #' + (t.pomodoroCount + 1);
      } else if (t.mode === 'stopwatch') {
        phaseLabel = t.running ? 'Elapsed' : 'Stopwatch';
      } else {
        phaseLabel = t.completed ? 'Complete!' : (t.running ? 'Focusing' : 'Countdown');
      }
      root.querySelector('#tm-phase').textContent = phaseLabel;

      const ring = root.querySelector('#tm-ring');
      ring.setAttribute('stroke', t.phase === 'break' ? 'var(--success)' : t.habitColor || 'var(--accent)');
      let progress = 0;
      if (t.mode === 'stopwatch') {
        progress = Math.min(1, t.elapsedSec / Math.max(1, t.totalSec));
      } else {
        progress = 1 - t.remainingSec / Math.max(1, t.totalSec);
      }
      ring.setAttribute('stroke-dashoffset', (circ * (1 - progress)).toFixed(1));

      const toggleBtn = root.querySelector('#tm-toggle');
      toggleBtn.innerHTML = t.running
        ? HF.icon('pause', 16) + ' Pause'
        : HF.icon('play', 16) + ' Start';

      const today = HF.todayStr();
      const state = HF.Store.getState();
      const h = state.habits.find((x) => x.id === t.habitId);
      const already = Number(state.logs[today]?.[t.habitId]?.value) || 0;
      const pendingMins = t.elapsedSec > 0 ? Math.max(1, Math.round(t.elapsedSec / 60)) : 0;
      root.querySelector('#tm-logged-info').textContent =
        'Today: ' + already + ' / ' + (h ? h.targetValue : 30) + ' mins logged' +
        (pendingMins > 0 ? ' (+' + pendingMins + 'm ready to log)' : '');

      const logBtn = root.querySelector('#tm-log');
      if (logBtn) {
        logBtn.innerHTML = HF.icon('check', 15) + ' ' + (t.elapsedSec > 0 ? 'Log ' + pendingMins + 'm' : '+5m Quick Log');
      }
    };

    root.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => HF.Timer.setMode(b.getAttribute('data-mode')));
    });
    root.querySelector('#tm-toggle').addEventListener('click', () => HF.Timer.toggle());
    root.querySelector('#tm-reset').addEventListener('click', () => HF.Timer.reset());
    root.querySelector('#tm-log').addEventListener('click', () => {
      const t = HF.Timer.getSnapshot();
      const minsToLog = t.elapsedSec > 0 ? Math.max(1, Math.round(t.elapsedSec / 60)) : 5;
      HF.Timer.pause();
      const res = HF.Timer.logElapsed(minsToLog);
      if (res && res.habit) {
        toast('Logged +' + res.logged + ' mins to ' + res.habit.name + ' (' + res.total + '/' + res.target + ' mins).', 'success');
      }
      closeModal();
    });

    timerUnsub = HF.Timer.subscribe(updateView);
    updateView(HF.Timer.getSnapshot());
  }

  // ── Retroactive Day Check-In Editor Modal ────────────────────────────
  function openDayEditorModal(dateStr) {
    const renderBody = (root) => {
      const state = HF.Store.getState();
      const habits = state.habits.filter((h) => !h.archived && (!h.createdAt || h.createdAt <= dateStr));
      const container = root.querySelector('#retro-list');
      if (!habits.length) {
        container.innerHTML = '<div class="empty-state"><div class="empty-state-title">No habits tracked on this date</div></div>';
        return;
      }

      container.innerHTML = habits.map((h) => {
        const entry = state.logs[dateStr]?.[h.id];
        const status = entry?.status || '';
        const val = entry?.value || 0;
        const isMeasurable = h.type === 'measurable' || h.type === 'timer';
        return (
          '<div class="retro-row">' +
            '<div class="retro-info">' +
              '<span style="font-size:20px">' + esc(h.icon) + '</span>' +
              '<div>' +
                '<div style="font-weight:650;font-size:13.5px">' + esc(h.name) + '</div>' +
                '<div style="font-size:11.5px;color:var(--text-muted)">' + esc(h.category) + (isMeasurable ? ' · Target ' + h.targetValue + ' ' + esc(h.unit) : '') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="retro-controls">' +
              (isMeasurable
                ? '<input type="number" min="0" class="inline-input" style="width:74px" data-retro-val="' + esc(h.id) + '" value="' + esc(val) + '" aria-label="Value">'
                : '') +
              '<select class="select-input" data-retro-status="' + esc(h.id) + '" aria-label="Status">' +
                '<option value=""' + (status === '' ? ' selected' : '') + '>Pending</option>' +
                '<option value="completed"' + (status === 'completed' ? ' selected' : '') + '>' + (h.type === 'quit' ? 'Clean' : 'Completed') + '</option>' +
                (isMeasurable ? '<option value="partial"' + (status === 'partial' ? ' selected' : '') + '>Partial</option>' : '') +
                '<option value="skipped"' + (status === 'skipped' ? ' selected' : '') + '>Skipped</option>' +
                (h.type === 'quit' ? '<option value="slipped"' + (status === 'slipped' ? ' selected' : '') + '>Slipped</option>' : '') +
                '<option value="frozen"' + (status === 'frozen' ? ' selected' : '') + '>Frozen</option>' +
              '</select>' +
              '<button type="button" class="btn-icon sm' + (entry?.note ? ' has-note' : '') + '" data-retro-note="' + esc(h.id) + '" title="Reflection note">' + HF.icon('note', 15) + '</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      container.querySelectorAll('[data-retro-status]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const hid = sel.getAttribute('data-retro-status');
          const h = state.habits.find((x) => x.id === hid);
          const next = sel.value;
          if (!next) {
            HF.Store.logHabit(hid, dateStr, null);
          } else {
            const valInput = container.querySelector('[data-retro-val="' + hid + '"]');
            let val = valInput ? Number(valInput.value) || 0 : (next === 'completed' ? 1 : 0);
            if (next === 'completed' && h && (h.type === 'measurable' || h.type === 'timer') && val < h.targetValue) {
              val = h.targetValue;
              if (valInput) valInput.value = val;
            }
            HF.Store.logHabit(hid, dateStr, { status: next, value: val });
          }
        });
      });

      container.querySelectorAll('[data-retro-val]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const hid = inp.getAttribute('data-retro-val');
          const val = Math.max(0, Number(inp.value) || 0);
          HF.Store.logHabit(hid, dateStr, { value: val });
          const updated = HF.Store.getState().logs[dateStr]?.[hid];
          const sel = container.querySelector('[data-retro-status="' + hid + '"]');
          if (sel) sel.value = updated?.status || '';
        });
      });

      container.querySelectorAll('[data-retro-note]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const hid = btn.getAttribute('data-retro-note');
          openReflectionModal(hid, dateStr, () => {
            setTimeout(() => openDayEditorModal(dateStr), 20);
          });
        });
      });
    };

    const root = openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title">' + HF.icon('today', 18) + ' Edit Check-Ins — ' + esc(HF.formatDateDisplay(dateStr, 'long')) + '</h3>' +
        '<button class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div style="font-size:12.5px;color:var(--text-muted)">Changes save immediately and recalculate your streaks, heatmap, and analytics.</div>' +
        '<div id="retro-list" style="display:flex;flex-direction:column;gap:8px"></div>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-primary" data-modal-close>Done</button>' +
      '</div>',
      { size: 'wide' }
    );

    renderBody(root);
  }

  HF.UI = {
    openModal,
    closeModal,
    toast,
    burstAt,
    showTooltip,
    hideTooltip,
    confirmDialog,
    openHabitModal,
    openTaskModal,
    openReflectionModal,
    openTimerModal,
    openDayEditorModal,
  };
})(window);
