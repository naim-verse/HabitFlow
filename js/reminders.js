/**
 * HabitFlow — Lightweight Reminder Checker
 * Checks every 30s whether any scheduled active habit hits its custom reminder time
 * and fires an in-app toast banner (plus optional browser Notification).
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const firedToday = new Set();
  let lastDate = '';
  let intervalId = null;

  function checkReminders() {
    const state = HF.Store.getState();
    if (!state.settings.notificationsEnabled) return;

    const today = HF.todayStr();
    if (today !== lastDate) {
      firedToday.clear();
      lastDate = today;
    }

    const nowHHMM = HF.currentHHMM();
    state.habits.forEach((h) => {
      if (h.archived || !h.reminder?.enabled || h.reminder.time !== nowHHMM) return;
      const key = today + ':' + h.id + ':' + nowHHMM;
      if (firedToday.has(key)) return;
      if (!HF.Streaks.isHabitScheduledOnDate(h, today, state.settings)) return;
      if (HF.Streaks.isLogComplete(h, state.logs[today]?.[h.id])) return;

      firedToday.add(key);

      if (HF.UI && HF.UI.toast) {
        HF.UI.toast(
          'Reminder: ' + h.icon + ' ' + h.name,
          'info',
          {
            actionLabel: 'Mark Done',
            duration: 9000,
            onAction: () => {
              HF.Store.logHabit(h.id, today, { status: 'completed', value: h.targetValue || 1 });
            },
          }
        );
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('HabitFlow Reminder', {
            body: h.icon + ' ' + h.name + (h.description ? ' — ' + h.description : ''),
          });
        } catch (_err) {
          // Ignore Notification constructor restrictions on file://
        }
      }
    });
  }

  function start() {
    if (intervalId !== null) return;
    checkReminders();
    intervalId = setInterval(checkReminders, 30000);
  }

  function requestPermission() {
    if (typeof Notification === 'undefined') {
      return Promise.resolve('unsupported');
    }
    return Notification.requestPermission();
  }

  HF.Reminders = { start, checkReminders, requestPermission };
})(window);
