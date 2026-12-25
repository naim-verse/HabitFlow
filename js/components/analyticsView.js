/**
 * HabitFlow — Statistics & Analytics Dashboard View
 * Includes:
 *   - KPI Summary Cards
 *   - Achievements & Badges Grid (respects Gamification toggle)
 *   - GitHub-style Activity Heatmap (Year / 90d toggle + tooltips)
 *   - Completion Rate Chart (7d / 30d / All-Time, Bar / Line toggle)
 *   - Habit Insights (Most Consistent, Needs Attention, Best Weekday, Categories)
 *   - Interactive Monthly Calendar with click-to-edit retroactive check-ins
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  const todayDate = new Date();
  const viewState = {
    heatmapDays: 365, // 365 | 90
    chartRange: '30d', // '7d' | '30d' | 'all'
    chartType: 'bar', // 'bar' | 'line'
    calYear: todayDate.getFullYear(),
    calMonth: todayDate.getMonth(), // 0-indexed
    calHabitId: 'all',
  };

  function renderHeatmap(state) {
    const hm = HF.Analytics.getHeatmapData(state, viewState.heatmapDays, HF.todayStr());
    const colWidth = 16; // 13px cell + 3px gap
    const dayLabels = state.settings.weekStartsOn === 0
      ? ['Sun', '', 'Tue', '', 'Thu', '', 'Sat']
      : ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

    const monthLabelsHtml = hm.monthLabels
      .map((m) => '<span class="heatmap-month-lbl" style="left:' + (m.weekIndex * colWidth) + 'px">' + esc(m.label) + '</span>')
      .join('');

    const colsHtml = hm.weeks
      .map((week) =>
        '<div class="heatmap-col">' +
          week.map((cell) => {
            if (!cell.date) return '<div class="hm-cell empty"></div>';
            const cls = 'hm-cell' + (!cell.inRange ? ' out-range' : '') + (cell.inRange && cell.level > 0 ? ' lvl-' + cell.level : '');
            const tip = cell.inRange && cell.stats
              ? esc(HF.formatDateDisplay(cell.date, 'shortYear') + ' · ' + cell.stats.completed + '/' + Math.max(0, cell.stats.scheduled - cell.stats.frozen) + ' (' + cell.stats.rate + '%)' + (cell.stats.frozen > 0 ? ' · ❄️' : ''))
              : '';
            return '<div class="' + cls + '" data-hm-date="' + (cell.inRange ? cell.date : '') + '" data-tip="' + tip + '"></div>';
          }).join('') +
        '</div>'
      ).join('');

    return (
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">Activity Heatmap</h2>' +
            '<p class="card-desc">Daily consistency — click any square to view or edit check-ins</p>' +
          '</div>' +
          '<div class="segmented">' +
            '<button type="button" class="seg-btn' + (viewState.heatmapDays === 90 ? ' active' : '') + '" data-hm-days="90">90 Days</button>' +
            '<button type="button" class="seg-btn' + (viewState.heatmapDays === 365 ? ' active' : '') + '" data-hm-days="365">Year</button>' +
          '</div>' +
        '</div>' +
        '<div class="heatmap-scroll">' +
          '<div class="heatmap-inner">' +
            '<div class="heatmap-months" style="width:' + (hm.weeks.length * colWidth) + 'px">' + monthLabelsHtml + '</div>' +
            '<div class="heatmap-body">' +
              '<div class="heatmap-weekdays">' + dayLabels.map((l) => '<span>' + l + '</span>').join('') + '</div>' +
              '<div class="heatmap-grid">' + colsHtml + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="heatmap-legend">' +
          '<span>Less</span>' +
          '<span class="hm-cell"></span>' +
          '<span class="hm-cell lvl-1"></span>' +
          '<span class="hm-cell lvl-2"></span>' +
          '<span class="hm-cell lvl-3"></span>' +
          '<span class="hm-cell lvl-4"></span>' +
          '<span>More</span>' +
        '</div>' +
      '</section>'
    );
  }

  function renderCompletionChart(state) {
    const data = HF.Analytics.getCompletionChartData(state, viewState.chartRange, HF.todayStr());
    const W = 720;
    const H = 200;
    const padL = 36;
    const padR = 12;
    const padT = 14;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const yGrid = [0, 25, 50, 75, 100].map((v) => {
      const y = padT + plotH - (v / 100) * plotH;
      return (
        '<line class="chart-grid-line" x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '"/>' +
        '<text class="chart-axis-text" x="' + (padL - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + v + '%</text>'
      );
    }).join('');

    let bodySvg = '';
    const n = Math.max(1, data.length);
    if (viewState.chartType === 'bar') {
      const step = plotW / n;
      const barW = Math.max(4, Math.min(42, step * 0.68));
      bodySvg = data.map((d, i) => {
        const bh = Math.max(2, (d.rate / 100) * plotH);
        const x = padL + i * step + (step - barW) / 2;
        const y = padT + plotH - bh;
        const tip = esc(d.fullLabel + ': ' + d.rate + '% (' + d.completed + '/' + d.scheduled + ')');
        return (
          '<rect class="chart-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="4" data-tip="' + tip + '"/>' +
          (d.label
            ? '<text class="chart-axis-text" x="' + (x + barW / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(d.label) + '</text>'
            : '')
        );
      }).join('');
    } else {
      const coords = data.map((d, i) => {
        const x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
        const y = padT + plotH - (d.rate / 100) * plotH;
        return { x, y, d };
      });
      const linePath = coords.map((c, i) => (i === 0 ? 'M' : 'L') + c.x.toFixed(1) + ' ' + c.y.toFixed(1)).join(' ');
      const areaPath =
        linePath +
        ' L' + coords[coords.length - 1].x.toFixed(1) + ' ' + (padT + plotH) +
        ' L' + coords[0].x.toFixed(1) + ' ' + (padT + plotH) + ' Z';

      bodySvg =
        '<defs><linearGradient id="hfAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/>' +
          '<stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/>' +
        '</linearGradient></defs>' +
        '<path d="' + areaPath + '" fill="url(#hfAreaGrad)"/>' +
        '<path d="' + linePath + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
        coords.map((c) => {
          const tip = esc(c.d.fullLabel + ': ' + c.d.rate + '% (' + c.d.completed + '/' + c.d.scheduled + ')');
          return (
            '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" r="4.5" fill="var(--bg-elevated)" stroke="var(--accent)" stroke-width="2.2" style="cursor:pointer" data-tip="' + tip + '"/>' +
            (c.d.label
              ? '<text class="chart-axis-text" x="' + c.x.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(c.d.label) + '</text>'
              : '')
          );
        }).join('');
    }

    return (
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">Completion Rate</h2>' +
            '<p class="card-desc">Track consistency across weekly, monthly, and all-time horizons</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<div class="segmented">' +
              '<button type="button" class="seg-btn' + (viewState.chartRange === '7d' ? ' active' : '') + '" data-cr="7d">7D</button>' +
              '<button type="button" class="seg-btn' + (viewState.chartRange === '30d' ? ' active' : '') + '" data-cr="30d">30D</button>' +
              '<button type="button" class="seg-btn' + (viewState.chartRange === 'all' ? ' active' : '') + '" data-cr="all">All-Time</button>' +
            '</div>' +
            '<div class="segmented">' +
              '<button type="button" class="seg-btn' + (viewState.chartType === 'bar' ? ' active' : '') + '" data-ct="bar">Bar</button>' +
              '<button type="button" class="seg-btn' + (viewState.chartType === 'line' ? ' active' : '') + '" data-ct="line">Line</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="chart-container">' +
          '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
            yGrid + bodySvg +
          '</svg>' +
        '</div>' +
      '</section>'
    );
  }

  function renderCalendar(state) {
    const today = HF.todayStr();
    const y = viewState.calYear;
    const m = viewState.calMonth;
    const firstDateStr = y + '-' + HF.pad2(m + 1) + '-01';
    const daysInMonth = HF.getDaysInMonth(y, m);
    const weekStart = state.settings.weekStartsOn === 0 ? 0 : 1;
    const firstDow = HF.getWeekday(firstDateStr);
    const leadingBlanks = (firstDow - weekStart + 7) % 7;
    const wkLabels = weekStart === 0
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const filterHabit = viewState.calHabitId !== 'all'
      ? state.habits.find((h) => h.id === viewState.calHabitId)
      : null;

    let cells = '';
    for (let b = 0; b < leadingBlanks; b++) {
      cells += '<div class="cal-day cal-empty"></div>';
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = y + '-' + HF.pad2(m + 1) + '-' + HF.pad2(d);
      const isFuture = dStr > today;
      const isToday = dStr === today;

      let lvl = 0;
      let statText = '';
      let hasFreeze = false;
      let hasNote = false;

      if (!isFuture) {
        if (filterHabit) {
          const entry = state.logs[dStr]?.[filterHabit.id];
          hasFreeze = entry?.status === 'frozen';
          hasNote = Boolean(entry?.note);
          if (HF.Streaks.isLogComplete(filterHabit, entry)) {
            lvl = 4;
            statText = filterHabit.type === 'measurable' || filterHabit.type === 'timer'
              ? entry.value + ' ' + filterHabit.unit
              : 'Done';
          } else if (entry?.status === 'partial') {
            lvl = 2;
            statText = entry.value + '/' + filterHabit.targetValue;
          } else if (hasFreeze) {
            lvl = 1;
            statText = 'Frozen';
          } else if (entry?.status === 'slipped') {
            statText = 'Slip';
          } else if (entry?.status === 'skipped') {
            statText = 'Skip';
          }
        } else {
          const st = HF.Analytics.getDayStats(state, dStr);
          hasFreeze = st.frozen > 0;
          hasNote = st.notesCount > 0;
          if (st.scheduled > 0) {
            const eff = Math.max(0, st.scheduled - st.frozen);
            statText = st.completed + '/' + eff;
            if (st.completed > 0) {
              if (st.rate >= 90) lvl = 4;
              else if (st.rate >= 65) lvl = 3;
              else if (st.rate >= 35) lvl = 2;
              else lvl = 1;
            }
          }
        }
      }

      cells +=
        '<button type="button" class="cal-day' +
          (isFuture ? ' cal-future' : '') +
          (isToday ? ' cal-today' : '') +
          (lvl > 0 ? ' lvl-' + lvl : '') +
          '" data-cal-date="' + dStr + '"' + (isFuture ? ' disabled' : '') + '>' +
          '<div style="display:flex;width:100%;justify-content:space-between;align-items:center">' +
            '<span class="cal-num">' + d + '</span>' +
            '<span class="cal-dots">' +
              (hasFreeze ? '<span class="cal-dot-freeze" title="Streak Freeze"></span>' : '') +
              (hasNote ? '<span class="cal-dot-note" title="Has reflection note"></span>' : '') +
            '</span>' +
          '</div>' +
          '<span class="cal-stat">' + esc(statText) + '</span>' +
        '</button>';
    }

    return (
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">Interactive Monthly Calendar</h2>' +
            '<p class="card-desc">Click any past or current day to retroactively edit check-ins & notes</p>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<select id="cal-habit-filter" class="select-input">' +
              '<option value="all">All Habits</option>' +
              state.habits.filter((h) => !h.archived).map((h) =>
                '<option value="' + esc(h.id) + '"' + (viewState.calHabitId === h.id ? ' selected' : '') + '>' + esc(h.icon + ' ' + h.name) + '</option>'
              ).join('') +
            '</select>' +
            '<div class="date-nav">' +
              '<button type="button" class="btn-icon sm" id="cal-prev" aria-label="Previous month">' + HF.icon('chevLeft', 16) + '</button>' +
              '<span class="date-nav-label" style="min-width:120px;text-align:center">' + esc(HF.MONTHS_LONG[m] + ' ' + y) + '</span>' +
              '<button type="button" class="btn-icon sm" id="cal-next" aria-label="Next month">' + HF.icon('chevRight', 16) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="calendar-weekdays">' + wkLabels.map((w) => '<span>' + w + '</span>').join('') + '</div>' +
        '<div class="calendar-grid">' + cells + '</div>' +
      '</section>'
    );
  }

  function render(container, state) {
    const today = HF.todayStr();
    const insights = HF.Analytics.getHabitInsights(state, today);
    const badges = HF.Streaks.evaluateBadges(state, today);
    const unlockedCount = badges.filter((b) => b.unlocked).length;

    const badgesSection = state.settings.gamificationEnabled
      ? '<section class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">' + HF.icon('trophy', 18) + ' Milestones & Badges</h2>' +
              '<p class="card-desc">Toggle gamification anytime in Settings</p>' +
            '</div>' +
            '<span class="pill pill-accent">' + unlockedCount + ' / ' + badges.length + ' unlocked</span>' +
          '</div>' +
          '<div class="badges-grid">' +
            badges.map((b) => {
              const p = b.target > 0 ? Math.min(100, Math.round((b.progress / b.target) * 100)) : 0;
              return (
                '<div class="badge-card' + (b.unlocked ? ' unlocked' : '') + '">' +
                  '<div style="display:flex;justify-content:space-between;align-items:center">' +
                    '<span class="badge-icon">' + b.icon + '</span>' +
                    (b.unlocked ? '<span class="pill pill-success">Unlocked</span>' : '<span class="pill">' + b.progress + '/' + b.target + '</span>') +
                  '</div>' +
                  '<div class="badge-title">' + esc(b.title) + '</div>' +
                  '<div class="badge-desc">' + esc(b.desc) + '</div>' +
                  '<div class="badge-prog-track"><div class="badge-prog-fill" style="width:' + p + '%"></div></div>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</section>'
      : '';

    const html =
      '<div class="page-container view-enter">' +
        '<div class="page-header">' +
          '<div>' +
            '<h1 class="page-title">Analytics & Insights</h1>' +
            '<p class="page-subtitle">Spot patterns, celebrate consistency, and strengthen weak routines.</p>' +
          '</div>' +
        '</div>' +

        '<section class="grid-4">' +
          '<div class="kpi-card">' +
            '<span class="kpi-label">30-Day Consistency</span>' +
            '<span class="kpi-val" style="color:var(--accent-text)">' + insights.summary.overall30dRate + '%</span>' +
            '<span class="kpi-foot">Across scheduled habits</span>' +
          '</div>' +
          '<div class="kpi-card">' +
            '<span class="kpi-label">Active Streaks</span>' +
            '<span class="kpi-val">' + insights.summary.activeStreaksCount + '</span>' +
            '<span class="kpi-foot">Habits with momentum</span>' +
          '</div>' +
          '<div class="kpi-card">' +
            '<span class="kpi-label">Best All-Time Streak</span>' +
            '<span class="kpi-val" style="color:var(--success)">' + insights.summary.bestAllTimeStreak + 'd</span>' +
            '<span class="kpi-foot">Longest unbroken run</span>' +
          '</div>' +
          '<div class="kpi-card">' +
            '<span class="kpi-label">Total Check-Ins</span>' +
            '<span class="kpi-val">' + insights.summary.allTimeCheckIns + '</span>' +
            '<span class="kpi-foot">' + insights.summary.completedTasks + ' ' + (insights.summary.completedTasks === 1 ? 'task' : 'tasks') + ' completed</span>' +
          '</div>' +
        '</section>' +

        renderHeatmap(state) +

        '<div class="grid-2">' +
          '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
            '<div class="card-header" style="margin-bottom:2px">' +
              '<div><h2 class="card-title">Habit Insights</h2><p class="card-desc">Based on the past 30–60 days</p></div>' +
            '</div>' +
            (insights.mostConsistent
              ? '<div class="insight-card">' +
                  '<div class="insight-icon">' + esc(insights.mostConsistent.habit.icon) + '</div>' +
                  '<div class="insight-body">' +
                    '<div class="insight-kicker" style="color:var(--success)">Most Consistent Habit</div>' +
                    '<div class="insight-title">' + esc(insights.mostConsistent.habit.name) + '</div>' +
                  '</div>' +
                  '<span class="insight-metric" style="color:var(--success)">' + insights.mostConsistent.rate + '%</span>' +
                '</div>'
              : '') +
            (insights.needsAttention
              ? '<div class="insight-card">' +
                  '<div class="insight-icon">' + esc(insights.needsAttention.habit.icon) + '</div>' +
                  '<div class="insight-body">' +
                    '<div class="insight-kicker" style="color:var(--warning)">Needs Attention</div>' +
                    '<div class="insight-title">' + esc(insights.needsAttention.habit.name) + '</div>' +
                  '</div>' +
                  '<span class="insight-metric" style="color:var(--warning)">' + insights.needsAttention.rate + '%</span>' +
                '</div>'
              : '') +
            '<div style="margin-top:6px">' +
              '<div class="insight-kicker" style="margin-bottom:6px">Best Performing Day: <span style="color:var(--success)">' + esc(insights.bestWeekday.label + ' (' + insights.bestWeekday.rate + '%)') + '</span></div>' +
              '<div class="weekday-bars">' +
                insights.weekdayStats.map((w) =>
                  '<div class="wk-col' + (w.dow === insights.bestWeekday.dow ? ' best' : '') + '">' +
                    '<span class="wk-pct">' + w.rate + '%</span>' +
                    '<div class="wk-bar-track"><div class="wk-bar-fill" style="height:' + Math.max(4, w.rate) + '%"></div></div>' +
                    '<span class="wk-lbl">' + w.label + '</span>' +
                  '</div>'
                ).join('') +
              '</div>' +
            '</div>' +
          '</section>' +

          '<section class="card" style="display:flex;flex-direction:column;gap:14px">' +
            '<div class="card-header" style="margin-bottom:2px">' +
              '<div><h2 class="card-title">Category Breakdown</h2><p class="card-desc">30-day completion rate by life area</p></div>' +
            '</div>' +
            '<div class="cat-bar-list">' +
              insights.categoryStats.map((c) =>
                '<div class="cat-bar-row">' +
                  '<div class="cat-bar-head">' +
                    '<span>' + esc(c.name) + ' <span style="color:var(--text-faint);font-weight:500">(' + c.count + ')</span></span>' +
                    '<span>' + c.rate + '%</span>' +
                  '</div>' +
                  '<div class="cat-bar-track"><div class="cat-bar-fill" style="width:' + c.rate + '%;background:' + esc(c.color) + '"></div></div>' +
                '</div>'
              ).join('') +
            '</div>' +
          '</section>' +
        '</div>' +

        renderCompletionChart(state) +
        badgesSection +
        renderCalendar(state) +
      '</div>';

    container.innerHTML = html;

    // ── Bindings ───────────────────────────────────────────────────────
    container.querySelectorAll('[data-hm-days]').forEach((b) => {
      b.addEventListener('click', () => {
        viewState.heatmapDays = Number(b.getAttribute('data-hm-days'));
        render(container, HF.Store.getState());
      });
    });

    container.querySelectorAll('[data-cr]').forEach((b) => {
      b.addEventListener('click', () => {
        viewState.chartRange = b.getAttribute('data-cr');
        render(container, HF.Store.getState());
      });
    });

    container.querySelectorAll('[data-ct]').forEach((b) => {
      b.addEventListener('click', () => {
        viewState.chartType = b.getAttribute('data-ct');
        render(container, HF.Store.getState());
      });
    });

    // Tooltip bindings for heatmap cells & chart elements
    container.querySelectorAll('[data-tip]').forEach((el) => {
      const tip = el.getAttribute('data-tip');
      if (!tip) return;
      el.addEventListener('mouseenter', (e) => HF.UI.showTooltip(tip, e.clientX, e.clientY));
      el.addEventListener('mousemove', (e) => HF.UI.showTooltip(tip, e.clientX, e.clientY));
      el.addEventListener('mouseleave', () => HF.UI.hideTooltip());
    });

    // Click heatmap cell -> open retroactive editor
    container.querySelectorAll('[data-hm-date]').forEach((cell) => {
      const dStr = cell.getAttribute('data-hm-date');
      if (!dStr) return;
      cell.addEventListener('click', () => {
        HF.UI.hideTooltip();
        HF.UI.openDayEditorModal(dStr);
      });
    });

    // Calendar navigation & click
    container.querySelector('#cal-prev').addEventListener('click', () => {
      viewState.calMonth -= 1;
      if (viewState.calMonth < 0) {
        viewState.calMonth = 11;
        viewState.calYear -= 1;
      }
      render(container, HF.Store.getState());
    });
    container.querySelector('#cal-next').addEventListener('click', () => {
      viewState.calMonth += 1;
      if (viewState.calMonth > 11) {
        viewState.calMonth = 0;
        viewState.calYear += 1;
      }
      render(container, HF.Store.getState());
    });
    container.querySelector('#cal-habit-filter').addEventListener('change', (e) => {
      viewState.calHabitId = e.target.value;
      render(container, HF.Store.getState());
    });
    container.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dStr = btn.getAttribute('data-cal-date');
        if (dStr) HF.UI.openDayEditorModal(dStr);
      });
    });
  }

  HF.AnalyticsView = { render };
})(window);
