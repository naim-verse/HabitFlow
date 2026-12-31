/**
 * Chhondo (ছন্দ) — Native Android Zero-Delay Alarm & In-App Reminder Engine
 *
 * - On Android APK: syncs every enabled Habit & Task reminder to native AlarmManager
 *   (`setExactAndAllowWhileIdle`) so push notifications arrive on time even when
 *   the app is closed, minimized, or after phone reboot.
 * - In-app & Web Browser: polls every 15s with a 15-minute grace window so timer
 *   drift or brief background throttling never misses a reminder.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const firedToday = new Set();
  const listeners = new Set();
  let lastDate = '';
  let intervalId = null;
  let permResolver = null;

  function hasNativeReminders() {
    return Boolean(
      global.AndroidBridge &&
      typeof global.AndroidBridge.syncReminders === 'function'
    );
  }

  function hashCode(str) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h % 2000000000) + 1000;
  }

  function hhmmToMins(hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return -1;
    const p = hhmm.split(':').map(Number);
    return p[0] * 60 + p[1];
  }

  function emitStatus() {
    const snap = getStatus();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_e) {}
    });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  function buildNativeItems(state) {
    const today = HF.todayStr();
    const globalRest = Array.isArray(state.settings.globalRestDays) ? state.settings.globalRestDays : [];
    const items = [];

    // 1. Active Habit reminders
    state.habits.forEach((h) => {
      if (h.archived || !h.reminder?.enabled || !h.reminder.time) return;
      const freq = h.frequency || { kind: 'daily' };
      let repeatMode = 'daily';
      if (freq.kind === 'specific_days') repeatMode = 'specific_days';
      else if (freq.kind === 'interval') repeatMode = 'interval';

      const restDays = Array.from(new Set(globalRest.concat(Array.isArray(h.restDays) ? h.restDays : [])));
      const completedToday = HF.Streaks.isLogComplete(h, state.logs[today]?.[h.id]) ||
        state.logs[today]?.[h.id]?.status === 'frozen';

      items.push({
        code: hashCode('habit:' + h.id),
        kind: 'habit',
        title: (h.icon ? h.icon + ' ' : '') + h.name,
        body: h.description || ('Time for your ' + (h.category || 'daily') + ' habit!'),
        time: h.reminder.time,
        repeatMode,
        daysOfWeek: Array.isArray(freq.daysOfWeek) ? freq.daysOfWeek : [],
        intervalDays: freq.intervalDays || 1,
        restDays,
        anchorDate: h.createdAt || today,
        completedToday: Boolean(completedToday),
      });
    });

    // 2. Open Task reminders
    state.tasks.forEach((t) => {
      if (t.completed || !t.reminder?.enabled || !t.reminder.time) return;
      items.push({
        code: hashCode('task:' + t.id),
        kind: 'task',
        title: 'Task: ' + t.title,
        body: t.notes || (t.priority === 'high' ? 'High-priority task reminder.' : 'Scheduled task reminder in Chhondo.'),
        time: t.reminder.time,
        repeatMode: 'once',
        dueDate: t.dueDate || '',
        completedToday: false,
      });
    });

    return items;
  }

  function syncNativeReminders() {
    if (!hasNativeReminders()) return;
    try {
      const state = HF.Store.getState();
      if (!state.settings.notificationsEnabled) {
        global.AndroidBridge.cancelAllReminders();
        return;
      }
      const items = buildNativeItems(state);
      global.AndroidBridge.syncReminders(JSON.stringify(items));
    } catch (err) {
      console.warn('Chhondo: Failed to sync native reminders.', err);
    }
  }

  function fireInAppOrWeb(key, title, body, onAction, actionLabel) {
    firedToday.add(key);

    if (HF.UI && HF.UI.toast) {
      HF.UI.toast(title, 'info', {
        actionLabel,
        duration: 10000,
        onAction,
      });
    }

    // Only fire Web Notification API when NOT running inside native Android APK
    // (Android APK delivers rich native AlarmManager notifications instead)
    if (!hasNativeReminders() && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('Chhondo · ছন্দ', { body: title + (body ? ' — ' + body : '') });
      } catch (_err) {
        // Ignore on file:// origins
      }
    }
  }

  function checkReminders() {
    const state = HF.Store.getState();
    if (!state.settings.notificationsEnabled) return;

    const today = HF.todayStr();
    if (today !== lastDate) {
      firedToday.clear();
      lastDate = today;
    }

    const nowMins = hhmmToMins(HF.currentHHMM());
    const GRACE_MINS = 15; // Grace window avoids missed minutes when timer drifts

    // Check active habits
    state.habits.forEach((h) => {
      if (h.archived || !h.reminder?.enabled) return;
      const remMins = hhmmToMins(h.reminder.time);
      if (remMins < 0 || nowMins < remMins || nowMins - remMins > GRACE_MINS) return;
      const key = today + ':hab:' + h.id + ':' + h.reminder.time;
      if (firedToday.has(key)) return;
      if (!HF.Streaks.isHabitScheduledOnDate(h, today, state.settings)) return;
      if (HF.Streaks.isLogComplete(h, state.logs[today]?.[h.id])) return;

      fireInAppOrWeb(
        key,
        'Reminder: ' + h.icon + ' ' + h.name,
        h.description,
        () => HF.Store.logHabit(h.id, today, { status: 'completed', value: h.targetValue || 1 }),
        'Mark Done'
      );
    });

    // Check open tasks
    state.tasks.forEach((t) => {
      if (t.completed || !t.reminder?.enabled) return;
      if (t.dueDate && t.dueDate > today) return;
      const remMins = hhmmToMins(t.reminder.time);
      if (remMins < 0 || nowMins < remMins || nowMins - remMins > GRACE_MINS) return;
      const key = today + ':tsk:' + t.id + ':' + t.reminder.time;
      if (firedToday.has(key)) return;

      fireInAppOrWeb(
        key,
        'Task Reminder: ' + t.title,
        t.notes,
        () => HF.Store.toggleTask(t.id),
        'Complete'
      );
    });
  }

  function getStatus() {
    const state = HF.Store.getState();
    const scheduledCount = buildNativeItems(state).length;

    if (global.AndroidBridge && typeof global.AndroidBridge.getNotificationStatus === 'function') {
      try {
        const raw = JSON.parse(global.AndroidBridge.getNotificationStatus());
        return {
          isAndroid: true,
          supported: true,
          permission: raw.permission === 'granted' ? 'granted' : 'denied',
          exactAlarm: Boolean(raw.exactAlarm),
          batteryOptimized: Boolean(raw.batteryOptimized),
          sdkInt: Number(raw.sdkInt) || 0,
          scheduledCount,
        };
      } catch (_e) {}
    }

    const webPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    return {
      isAndroid: false,
      supported: webPerm !== 'unsupported',
      permission: webPerm,
      exactAlarm: true,
      batteryOptimized: false,
      sdkInt: 0,
      scheduledCount,
    };
  }

  function requestPermission() {
    if (global.AndroidBridge && typeof global.AndroidBridge.requestNotificationPermission === 'function') {
      return new Promise((resolve) => {
        permResolver = resolve;
        global.AndroidBridge.requestNotificationPermission();
        // Fallback timeout if user went straight to Settings screen
        setTimeout(() => {
          if (permResolver) {
            const fn = permResolver;
            permResolver = null;
            fn(getStatus().permission);
          }
        }, 12000);
      });
    }
    if (typeof Notification === 'undefined') {
      return Promise.resolve('unsupported');
    }
    return Notification.requestPermission().then((res) => {
      emitStatus();
      return res;
    });
  }

  function _onNativePermissionResult(granted) {
    if (permResolver) {
      const fn = permResolver;
      permResolver = null;
      fn(granted ? 'granted' : 'denied');
    }
    if (granted) syncNativeReminders();
    emitStatus();
  }

  function requestExactAlarm() {
    if (global.AndroidBridge && typeof global.AndroidBridge.requestExactAlarmPermission === 'function') {
      global.AndroidBridge.requestExactAlarmPermission();
    }
  }

  function openBatterySettings() {
    if (global.AndroidBridge && typeof global.AndroidBridge.openBatteryOptimizationSettings === 'function') {
      global.AndroidBridge.openBatteryOptimizationSettings();
    }
  }

  function sendTest(delaySec) {
    const sec = Number(delaySec) || 0;
    if (global.AndroidBridge && typeof global.AndroidBridge.sendTestNotification === 'function') {
      global.AndroidBridge.sendTestNotification(sec);
      if (HF.UI && HF.UI.toast) {
        HF.UI.toast(
          sec > 0
            ? 'Test alert scheduled in ' + sec + 's — minimize or lock the phone to test!'
            : 'Test notification sent!',
          'success'
        );
      }
      return;
    }

    const trigger = () => {
      if (HF.UI && HF.UI.toast) {
        HF.UI.toast('Test reminder: Chhondo · ছন্দ alerts are active!', 'success');
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Chhondo · ছন্দ', { body: 'Notifications are working on time!' });
        } catch (_e) {}
      }
    };
    if (sec > 0) {
      if (HF.UI && HF.UI.toast) HF.UI.toast('Web test scheduled in ' + sec + 's...', 'info');
      setTimeout(trigger, sec * 1000);
    } else {
      trigger();
    }
  }

  function onResume() {
    syncNativeReminders();
    checkReminders();
    emitStatus();
  }

  function start() {
    if (intervalId !== null) return;
    syncNativeReminders();
    checkReminders();
    intervalId = setInterval(checkReminders, 15000);
    HF.Store.subscribe(() => {
      syncNativeReminders();
    });
  }

  let launchPromptShown = false;

  function promptIfNeededOnLaunch() {
    if (launchPromptShown) return;
    if (HF.AppLock && typeof HF.AppLock.isLocked === 'function' && HF.AppLock.isLocked()) {
      return; // Wait until user unlocks; AppLock calls this again after unlock
    }
    const status = getStatus();
    if (!status.supported || status.permission === 'granted') return;
    if (!HF.UI || typeof HF.UI.openModal !== 'function') return;
    launchPromptShown = true;

    const root = HF.UI.openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title">' + HF.icon('bell', 19) + ' Enable Notifications</h3>' +
        '<button type="button" class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body" style="gap:10px">' +
        '<p style="font-size:14.5px;color:var(--text-secondary)">Allow notifications so <strong>Chhondo · ছন্দ</strong> can remind you about your daily habits and tasks right on time.</p>' +
      '</div>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Not Now</button>' +
        '<button type="button" class="btn btn-primary btn-sm" id="notif-prompt-allow">' + HF.icon('bell', 14) + ' Allow Notifications</button>' +
      '</div>',
      { size: 'narrow' }
    );

    const allowBtn = root.querySelector('#notif-prompt-allow');
    if (allowBtn) {
      allowBtn.addEventListener('click', () => {
        HF.UI.closeModal();
        requestPermission().then((res) => {
          if (res === 'granted' && HF.UI.toast) {
            HF.UI.toast('Notifications enabled!', 'success');
          }
        });
      });
    }
  }

  HF.Reminders = {
    start,
    checkReminders,
    syncNativeReminders,
    getStatus,
    requestPermission,
    requestExactAlarm,
    openBatterySettings,
    sendTest,
    onResume,
    promptIfNeededOnLaunch,
    subscribe,
    _onNativePermissionResult,
  };
})(window);
