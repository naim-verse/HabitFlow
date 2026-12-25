/**
 * HabitFlow — Streak Calculation & Badge Engine
 * Handles all frequency types (daily, specific_days, times_per_week,
 * times_per_month, interval), rest days, streak freezes, and milestones.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;

  function isRestDay(habit, dateStr, settings) {
    const dow = HF.getWeekday(dateStr);
    if (Array.isArray(habit.restDays) && habit.restDays.includes(dow)) return true;
    if (settings && Array.isArray(settings.globalRestDays) && settings.globalRestDays.includes(dow)) {
      return true;
    }
    return false;
  }

  function isHabitScheduledOnDate(habit, dateStr, settings) {
    if (!habit || habit.archived) return false;
    if (habit.createdAt && dateStr < habit.createdAt) return false;
    if (isRestDay(habit, dateStr, settings)) return false;

    const freq = habit.frequency || { kind: 'daily' };
    switch (freq.kind) {
      case 'daily':
        return true;
      case 'specific_days':
        return Array.isArray(freq.daysOfWeek) && freq.daysOfWeek.includes(HF.getWeekday(dateStr));
      case 'times_per_week':
      case 'times_per_month':
        // Flexible-frequency habits can be checked in on any non-rest day
        return true;
      case 'interval': {
        const step = Math.max(1, parseInt(freq.intervalDays, 10) || 1);
        const diff = HF.diffDays(habit.createdAt || dateStr, dateStr);
        return diff >= 0 && diff % step === 0;
      }
      default:
        return true;
    }
  }

  function isLogComplete(habit, log) {
    if (!log) return false;
    if (log.status === 'completed') return true;
    if (habit.type === 'measurable' || habit.type === 'timer') {
      return log.status !== 'skipped' && log.status !== 'frozen' && log.status !== 'slipped' &&
        (Number(log.value) || 0) >= (Number(habit.targetValue) || 1);
    }
    return false;
  }

  function getPeriodStats(habit, logs, refDateStr, settings) {
    const freq = habit.frequency || { kind: 'daily' };
    const weekStart = HF.getStartOfWeek(refDateStr, settings?.weekStartsOn);
    let progress = 0;
    let target = 0;
    let label = '';

    if (freq.kind === 'times_per_week') {
      target = freq.targetPerPeriod || 3;
      label = 'this week';
      for (let i = 0; i < 7; i++) {
        const d = HF.addDays(weekStart, i);
        const entry = logs[d]?.[habit.id];
        if (isLogComplete(habit, entry)) progress++;
      }
    } else if (freq.kind === 'times_per_month') {
      target = freq.targetPerPeriod || 8;
      label = 'this month';
      const mk = HF.getMonthKey(refDateStr);
      Object.keys(logs).forEach((d) => {
        if (d.startsWith(mk) && isLogComplete(habit, logs[d]?.[habit.id])) {
          progress++;
        }
      });
    }

    return { progress, target, label };
  }

  function computeHabitStreaks(habit, logs, settings, todayStr) {
    const today = todayStr || HF.todayStr();
    const startDate = habit.createdAt && habit.createdAt <= today ? habit.createdAt : today;
    const freq = habit.frequency || { kind: 'daily' };
    const totalDays = Math.min(730, Math.max(0, HF.diffDays(startDate, today)));

    // Count total completions across all logs
    let totalCompletions = 0;
    Object.keys(logs).forEach((d) => {
      if (isLogComplete(habit, logs[d]?.[habit.id])) totalCompletions++;
    });

    // Flexible period habits (times_per_week / times_per_month):
    // Track streak in completed periods (weeks/months) while also exposing periodProgress
    if (freq.kind === 'times_per_week' || freq.kind === 'times_per_month') {
      const periodStats = getPeriodStats(habit, logs, today, settings);
      const target = Math.max(1, freq.targetPerPeriod || (freq.kind === 'times_per_week' ? 3 : 8));
      const weekStartsOn = settings?.weekStartsOn;

      // Build ordered list of periods from startDate to today
      const periodKeys = [];
      const seen = new Set();
      for (let offset = totalDays; offset >= 0; offset--) {
        const d = HF.addDays(today, -offset);
        const key = freq.kind === 'times_per_week'
          ? HF.getStartOfWeek(d, weekStartsOn)
          : HF.getMonthKey(d);
        if (!seen.has(key)) {
          seen.add(key);
          periodKeys.push(key);
        }
      }

      const periodCounts = {};
      Object.keys(logs).forEach((d) => {
        if (d > today) return;
        const entry = logs[d]?.[habit.id];
        if (!isLogComplete(habit, entry) && entry?.status !== 'frozen') return;
        const key = freq.kind === 'times_per_week'
          ? HF.getStartOfWeek(d, weekStartsOn)
          : HF.getMonthKey(d);
        periodCounts[key] = (periodCounts[key] || 0) + 1;
      });

      let bestStreak = 0;
      let run = 0;
      periodKeys.forEach((pk) => {
        if ((periodCounts[pk] || 0) >= target) {
          run++;
          if (run > bestStreak) bestStreak = run;
        } else if (pk !== periodKeys[periodKeys.length - 1]) {
          run = 0;
        }
      });

      // Current streak: count backwards from current period (if met) or previous period
      let currentStreak = 0;
      let idx = periodKeys.length - 1;
      if (idx >= 0 && (periodCounts[periodKeys[idx]] || 0) < target) {
        idx--; // Current period still in progress
      }
      while (idx >= 0 && (periodCounts[periodKeys[idx]] || 0) >= target) {
        currentStreak++;
        idx--;
      }

      return {
        currentStreak,
        bestStreak: Math.max(bestStreak, currentStreak),
        totalCompletions,
        streakUnit: freq.kind === 'times_per_week' ? 'wk' : 'mo',
        periodProgress: periodStats.progress,
        periodTarget: periodStats.target,
        periodLabel: periodStats.label,
      };
    }

    // Scheduled-day habits (daily, specific_days, interval)
    let bestStreak = 0;
    let running = 0;

    for (let offset = totalDays; offset >= 0; offset--) {
      const d = HF.addDays(today, -offset);
      const entry = logs[d]?.[habit.id];
      const scheduled = isHabitScheduledOnDate(habit, d, settings);
      const complete = isLogComplete(habit, entry);
      const frozen = entry?.status === 'frozen';

      if (complete) {
        running++;
        if (running > bestStreak) bestStreak = running;
      } else if (frozen) {
        // Streak freeze bridges the streak without incrementing or breaking
      } else if (!scheduled) {
        // Rest or unscheduled day bridges the streak
      } else if (d === today) {
        // Today still in progress — don't break streak yet unless explicitly slipped
        if (entry?.status === 'slipped') running = 0;
      } else {
        running = 0;
      }
    }

    // Compute currentStreak backwards from today
    let currentStreak = 0;
    for (let offset = 0; offset <= totalDays; offset++) {
      const d = HF.addDays(today, -offset);
      const entry = logs[d]?.[habit.id];
      const scheduled = isHabitScheduledOnDate(habit, d, settings);
      const complete = isLogComplete(habit, entry);
      const frozen = entry?.status === 'frozen';

      if (complete) {
        currentStreak++;
      } else if (frozen) {
        continue;
      } else if (!scheduled) {
        continue;
      } else if (d === today && entry?.status !== 'slipped') {
        continue; // Pending today does not break streak
      } else {
        break;
      }
    }

    return {
      currentStreak,
      bestStreak: Math.max(bestStreak, currentStreak),
      totalCompletions,
      streakUnit: 'day',
      periodProgress: 0,
      periodTarget: 0,
      periodLabel: '',
    };
  }

  function evaluateBadges(state, todayStr) {
    const today = todayStr || HF.todayStr();
    const activeHabits = state.habits.filter((h) => !h.archived);
    let maxBestDayStreak = 0;
    let totalCheckIns = 0;
    let maxQuitStreak = 0;
    let totalTimerMinutes = 0;

    state.habits.forEach((h) => {
      const st = computeHabitStreaks(h, state.logs, state.settings, today);
      totalCheckIns += st.totalCompletions;
      if (st.streakUnit === 'day' && st.bestStreak > maxBestDayStreak) {
        maxBestDayStreak = st.bestStreak;
      }
      if (h.type === 'quit' && st.bestStreak > maxQuitStreak) {
        maxQuitStreak = st.bestStreak;
      }
    });

    // Sum timer minutes across all logs
    const timerIds = new Set(state.habits.filter((h) => h.type === 'timer').map((h) => h.id));
    Object.keys(state.logs).forEach((d) => {
      Object.keys(state.logs[d]).forEach((hid) => {
        if (timerIds.has(hid)) {
          totalTimerMinutes += Number(state.logs[d][hid].value) || 0;
        }
      });
    });

    // Count completed tasks
    const completedTasks = state.tasks.filter((t) => t.completed).length;

    // Check if user has ever achieved a Perfect Day (all scheduled daily habits done)
    let perfectDays = 0;
    Object.keys(state.logs).forEach((d) => {
      const dailyScheduled = activeHabits.filter(
        (h) => h.frequency.kind !== 'times_per_week' &&
               h.frequency.kind !== 'times_per_month' &&
               isHabitScheduledOnDate(h, d, state.settings)
      );
      if (dailyScheduled.length >= 2) {
        const allDone = dailyScheduled.every((h) => {
          const entry = state.logs[d]?.[h.id];
          return isLogComplete(h, entry) || entry?.status === 'frozen';
        });
        if (allDone) perfectDays++;
      }
    });

    const defs = [
      {
        id: 'first_step',
        title: 'First Step',
        desc: 'Complete your first habit check-in.',
        icon: '🌱',
        progress: Math.min(totalCheckIns, 1),
        target: 1,
        unlocked: totalCheckIns >= 1,
      },
      {
        id: 'streak_7',
        title: '7-Day Flame',
        desc: 'Reach a 7-day streak on any habit.',
        icon: '🔥',
        progress: Math.min(maxBestDayStreak, 7),
        target: 7,
        unlocked: maxBestDayStreak >= 7,
      },
      {
        id: 'streak_14',
        title: '14-Day Momentum',
        desc: 'Maintain a 14-day unbroken streak.',
        icon: '⚡',
        progress: Math.min(maxBestDayStreak, 14),
        target: 14,
        unlocked: maxBestDayStreak >= 14,
      },
      {
        id: 'streak_30',
        title: '30-Day Master',
        desc: 'Hit the legendary 30-day milestone.',
        icon: '🏆',
        progress: Math.min(maxBestDayStreak, 30),
        target: 30,
        unlocked: maxBestDayStreak >= 30,
      },
      {
        id: 'streak_100',
        title: '100-Day Legend',
        desc: 'Sustain a habit for 100 days straight.',
        icon: '👑',
        progress: Math.min(maxBestDayStreak, 100),
        target: 100,
        unlocked: maxBestDayStreak >= 100,
      },
      {
        id: 'perfect_day',
        title: 'Perfect Day',
        desc: 'Complete every scheduled habit in a day.',
        icon: '🌟',
        progress: Math.min(perfectDays, 1),
        target: 1,
        unlocked: perfectDays >= 1,
      },
      {
        id: 'clean_slate',
        title: 'Clean Slate',
        desc: 'Stay clean on a quit habit for 14 days.',
        icon: '🛡️',
        progress: Math.min(maxQuitStreak, 14),
        target: 14,
        unlocked: maxQuitStreak >= 14,
      },
      {
        id: 'focus_champ',
        title: 'Focus Champion',
        desc: 'Log 600+ minutes in timer habits.',
        icon: '⏱️',
        progress: Math.min(totalTimerMinutes, 600),
        target: 600,
        unlocked: totalTimerMinutes >= 600,
      },
      {
        id: 'task_crusher',
        title: 'Task Crusher',
        desc: 'Complete 5 to-do tasks.',
        icon: '✅',
        progress: Math.min(completedTasks, 5),
        target: 5,
        unlocked: completedTasks >= 5,
      },
    ];

    return defs;
  }

  HF.Streaks = {
    isRestDay,
    isHabitScheduledOnDate,
    isLogComplete,
    getPeriodStats,
    computeHabitStreaks,
    evaluateBadges,
  };
})(window);
