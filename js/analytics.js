/**
 * HabitFlow — Analytics & Insights Engine
 * Pure computation functions powering the Heatmap, Completion Charts,
 * Habit Insights, and Monthly Calendar.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;

  function getDayStats(state, dateStr) {
    const activeHabits = state.habits.filter((h) => !h.archived);
    let scheduled = 0;
    let completed = 0;
    let partial = 0;
    let frozen = 0;
    let skipped = 0;
    let slipped = 0;
    let notesCount = 0;

    activeHabits.forEach((h) => {
      const entry = state.logs[dateStr]?.[h.id];
      const isScheduled = HF.Streaks.isHabitScheduledOnDate(h, dateStr, state.settings);
      const isFlex = h.frequency.kind === 'times_per_week' || h.frequency.kind === 'times_per_month';
      const done = HF.Streaks.isLogComplete(h, entry);

      if (entry?.note) notesCount++;

      // For flexible habits, only count them in daily denominator if logged or completed
      if (isFlex) {
        if (done) {
          scheduled++;
          completed++;
        } else if (entry?.status === 'frozen') {
          frozen++;
        } else if (entry?.status === 'skipped') {
          skipped++;
        }
        return;
      }

      if (!isScheduled) return;
      scheduled++;

      if (done) {
        completed++;
      } else if (entry?.status === 'frozen') {
        frozen++;
      } else if (entry?.status === 'partial') {
        partial++;
      } else if (entry?.status === 'skipped') {
        skipped++;
      } else if (entry?.status === 'slipped') {
        slipped++;
      }
    });

    const effectiveScheduled = Math.max(0, scheduled - frozen);
    const rate = effectiveScheduled > 0
      ? Math.round((completed / effectiveScheduled) * 100)
      : (frozen > 0 && scheduled > 0 ? 100 : 0);

    return {
      date: dateStr,
      scheduled,
      completed,
      partial,
      frozen,
      skipped,
      slipped,
      notesCount,
      rate,
    };
  }

  function getDailyCompletionSeries(state, days, endDateStr) {
    const end = endDateStr || HF.todayStr();
    const series = [];
    for (let i = days - 1; i >= 0; i--) {
      series.push(getDayStats(state, HF.addDays(end, -i)));
    }
    return series;
  }

  function getHeatmapData(state, numDays, endDateStr) {
    const end = endDateStr || HF.todayStr();
    const startRaw = HF.addDays(end, -(numDays - 1));
    // Align grid start to Monday (or configured weekStartsOn)
    const startAligned = HF.getStartOfWeek(startRaw, state.settings.weekStartsOn);
    const totalCells = HF.diffDays(startAligned, end) + 1;

    const weeks = [];
    let currentWeek = [];
    const monthLabels = [];
    let lastMonth = '';

    for (let i = 0; i < totalCells; i++) {
      const d = HF.addDays(startAligned, i);
      const stats = getDayStats(state, d);
      const inRange = d >= startRaw && d <= end;
      let level = 0;
      if (inRange && stats.completed > 0) {
        if (stats.rate >= 90) level = 4;
        else if (stats.rate >= 65) level = 3;
        else if (stats.rate >= 35) level = 2;
        else level = 1;
      }

      if (currentWeek.length === 0) {
        const mk = HF.getMonthKey(d);
        if (mk !== lastMonth) {
          const dt = HF.parseDate(d);
          monthLabels.push({ weekIndex: weeks.length, label: HF.MONTHS_SHORT[dt.getMonth()] });
          lastMonth = mk;
        }
      }

      currentWeek.push({
        date: d,
        inRange,
        level,
        stats,
      });

      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push({ date: null, inRange: false, level: 0, stats: null });
      }
      weeks.push(currentWeek);
    }

    return { weeks, monthLabels, numDays };
  }

  function getCompletionChartData(state, range, endDateStr) {
    const end = endDateStr || HF.todayStr();
    if (range === '7d') {
      return getDailyCompletionSeries(state, 7, end).map((pt) => {
        const d = HF.parseDate(pt.date);
        return {
          label: HF.DAYS_SHORT[d.getDay()],
          fullLabel: HF.formatDateDisplay(pt.date, 'long'),
          rate: pt.rate,
          completed: pt.completed,
          scheduled: pt.scheduled,
        };
      });
    }

    if (range === '30d') {
      return getDailyCompletionSeries(state, 30, end).map((pt, i) => {
        const d = HF.parseDate(pt.date);
        return {
          label: i % 5 === 0 || i === 29 ? HF.MONTHS_SHORT[d.getMonth()] + ' ' + d.getDate() : '',
          fullLabel: HF.formatDateDisplay(pt.date, 'long'),
          rate: pt.rate,
          completed: pt.completed,
          scheduled: pt.scheduled,
        };
      });
    }

    // All-time aggregated by week (up to last 20 weeks / earliest habit date)
    let earliest = HF.addDays(end, -119);
    state.habits.forEach((h) => {
      if (h.createdAt && h.createdAt < earliest) earliest = h.createdAt;
    });
    const daysSpan = Math.min(365, Math.max(28, HF.diffDays(earliest, end) + 1));
    const daily = getDailyCompletionSeries(state, daysSpan, end);

    const buckets = new Map();
    daily.forEach((pt) => {
      const wk = HF.getStartOfWeek(pt.date, state.settings.weekStartsOn);
      if (!buckets.has(wk)) {
        buckets.set(wk, { wk, completed: 0, scheduled: 0, frozen: 0 });
      }
      const b = buckets.get(wk);
      b.completed += pt.completed;
      b.scheduled += pt.scheduled;
      b.frozen += pt.frozen;
    });

    const arr = Array.from(buckets.values()).sort((a, b) => a.wk.localeCompare(b.wk));
    const labelStep = Math.max(1, Math.floor(arr.length / 6));
    return arr.map((b, idx) => {
      const eff = Math.max(0, b.scheduled - b.frozen);
      const rate = eff > 0 ? Math.round((b.completed / eff) * 100) : 0;
      const d = HF.parseDate(b.wk);
      return {
        label: idx % labelStep === 0 || idx === arr.length - 1 ? HF.MONTHS_SHORT[d.getMonth()] + ' ' + d.getDate() : '',
        fullLabel: 'Week of ' + HF.formatDateDisplay(b.wk, 'shortYear'),
        rate,
        completed: b.completed,
        scheduled: eff,
      };
    });
  }

  function getHabitRate(state, habit, days, endDateStr) {
    const end = endDateStr || HF.todayStr();
    const start = habit.createdAt && habit.createdAt > HF.addDays(end, -(days - 1))
      ? habit.createdAt
      : HF.addDays(end, -(days - 1));
    const span = Math.max(1, HF.diffDays(start, end) + 1);

    if (habit.frequency.kind === 'times_per_week') {
      const targetPerWeek = habit.frequency.targetPerPeriod || 3;
      let completed = 0;
      for (let i = 0; i < span; i++) {
        const d = HF.addDays(start, i);
        if (HF.Streaks.isLogComplete(habit, state.logs[d]?.[habit.id])) completed++;
      }
      const expected = Math.max(1, Math.round((span / 7) * targetPerWeek));
      return { completed, scheduled: expected, rate: Math.min(100, Math.round((completed / expected) * 100)) };
    }

    if (habit.frequency.kind === 'times_per_month') {
      const targetPerMonth = habit.frequency.targetPerPeriod || 8;
      let completed = 0;
      for (let i = 0; i < span; i++) {
        const d = HF.addDays(start, i);
        if (HF.Streaks.isLogComplete(habit, state.logs[d]?.[habit.id])) completed++;
      }
      const expected = Math.max(1, Math.round((span / 30) * targetPerMonth));
      return { completed, scheduled: expected, rate: Math.min(100, Math.round((completed / expected) * 100)) };
    }

    let scheduled = 0;
    let completed = 0;
    for (let i = 0; i < span; i++) {
      const d = HF.addDays(start, i);
      if (!HF.Streaks.isHabitScheduledOnDate(habit, d, state.settings)) continue;
      const entry = state.logs[d]?.[habit.id];
      if (entry?.status === 'frozen') continue;
      scheduled++;
      if (HF.Streaks.isLogComplete(habit, entry)) completed++;
    }
    return {
      completed,
      scheduled,
      rate: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
    };
  }

  function getHabitInsights(state, todayStr) {
    const today = todayStr || HF.todayStr();
    const activeHabits = state.habits.filter((h) => !h.archived);

    // Per-habit 30-day rate
    const habitRates = activeHabits.map((h) => {
      const r = getHabitRate(state, h, 30, today);
      const streak = HF.Streaks.computeHabitStreaks(h, state.logs, state.settings, today);
      return { habit: h, rate: r.rate, completed: r.completed, scheduled: r.scheduled, streak };
    });

    const eligible = habitRates.filter((hr) => hr.scheduled >= 3);
    const sorted = (eligible.length ? eligible : habitRates).slice().sort((a, b) => b.rate - a.rate);
    const mostConsistent = sorted[0] || null;
    const needsAttention = sorted.length > 1 ? sorted[sorted.length - 1] : null;

    // Weekday performance (last 60 days, ordered Mon -> Sun)
    const buckets = Array.from({ length: 7 }, (_, dow) => ({ dow, label: HF.DAYS_SHORT[dow], completed: 0, scheduled: 0, frozen: 0 }));
    for (let i = 0; i < 60; i++) {
      const d = HF.addDays(today, -i);
      const st = getDayStats(state, d);
      const dow = HF.getWeekday(d);
      buckets[dow].completed += st.completed;
      buckets[dow].scheduled += st.scheduled;
      buckets[dow].frozen += st.frozen;
    }
    const order = [1, 2, 3, 4, 5, 6, 0];
    const weekdayStats = order.map((dow) => {
      const b = buckets[dow];
      const eff = Math.max(0, b.scheduled - b.frozen);
      return {
        dow,
        label: b.label,
        rate: eff > 0 ? Math.round((b.completed / eff) * 100) : 0,
      };
    });
    const bestWeekday = weekdayStats.reduce((best, cur) => (cur.rate > best.rate ? cur : best), weekdayStats[0]);

    // Category breakdown (30d)
    const catMap = {};
    habitRates.forEach((hr) => {
      const c = hr.habit.category || 'Other';
      if (!catMap[c]) {
        catMap[c] = { name: c, color: HF.Schema.getCategoryColor(c), completed: 0, scheduled: 0, count: 0 };
      }
      catMap[c].completed += hr.completed;
      catMap[c].scheduled += hr.scheduled;
      catMap[c].count += 1;
    });
    const categoryStats = Object.values(catMap)
      .map((c) => ({
        name: c.name,
        color: c.color,
        count: c.count,
        rate: c.scheduled > 0 ? Math.min(100, Math.round((c.completed / c.scheduled) * 100)) : 0,
      }))
      .sort((a, b) => b.rate - a.rate);

    // Summary KPIs
    const series30 = getDailyCompletionSeries(state, 30, today);
    let totDone = 0;
    let totEff = 0;
    series30.forEach((d) => {
      totDone += d.completed;
      totEff += Math.max(0, d.scheduled - d.frozen);
    });
    const overall30dRate = totEff > 0 ? Math.round((totDone / totEff) * 100) : 0;

    let allTimeCheckIns = 0;
    let activeStreaksCount = 0;
    let bestAllTimeStreak = 0;
    state.habits.forEach((h) => {
      const st = HF.Streaks.computeHabitStreaks(h, state.logs, state.settings, today);
      allTimeCheckIns += st.totalCompletions;
      if (!h.archived && st.currentStreak > 0) activeStreaksCount++;
      if (st.streakUnit === 'day' && st.bestStreak > bestAllTimeStreak) {
        bestAllTimeStreak = st.bestStreak;
      }
    });

    return {
      mostConsistent,
      needsAttention,
      weekdayStats,
      bestWeekday,
      categoryStats,
      summary: {
        overall30dRate,
        allTimeCheckIns,
        activeStreaksCount,
        bestAllTimeStreak,
        completedTasks: state.tasks.filter((t) => t.completed).length,
      },
    };
  }

  HF.Analytics = {
    getDayStats,
    getDailyCompletionSeries,
    getHeatmapData,
    getCompletionChartData,
    getHabitRate,
    getHabitInsights,
  };
})(window);
