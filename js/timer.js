/**
 * HabitFlow — Global Timer / Pomodoro / Stopwatch Controller
 * Runs independently of active view with targeted DOM callbacks (no full re-renders).
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;

  const listeners = new Set();
  let intervalId = null;

  const timer = {
    habitId: null,
    habitName: '',
    habitIcon: '⏱️',
    habitColor: '#6366f1',
    mode: 'countdown', // 'countdown' | 'pomodoro' | 'stopwatch'
    phase: 'work', // 'work' | 'break'
    running: false,
    elapsedSec: 0, // Total elapsed work seconds in current session (for logging)
    remainingSec: 1800, // For countdown/pomodoro
    totalSec: 1800, // Initial duration for progress ring
    workMins: 25,
    breakMins: 5,
    pomodoroCount: 0,
    completed: false,
  };

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn(Object.assign({}, timer));
      } catch (err) {
        console.error('Timer listener error:', err);
      }
    });
  }

  function playChime() {
    try {
      const settings = HF.Store.getState().settings;
      if (!settings.soundEnabled) return;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.12);
        osc.stop(ctx.currentTime + i * 0.12 + 0.46);
      });
    } catch (_err) {
      // Audio playback may be blocked until user interaction
    }
  }

  function configure(habit, overrideMode) {
    // Auto-log elapsed work minutes if switching away from a different habit with >= 1 min unlogged
    if (habit && timer.habitId && timer.habitId !== habit.id && timer.elapsedSec >= 60) {
      const prevRes = logElapsed(Math.max(1, Math.round(timer.elapsedSec / 60)));
      if (prevRes && prevRes.habit && HF.UI && HF.UI.toast) {
        HF.UI.toast('Auto-logged +' + prevRes.logged + 'm to ' + prevRes.habit.name + '.', 'info');
      }
    }
    stopInterval();
    const preset = habit?.timerPreset || {};
    const mode = overrideMode || preset.mode || 'countdown';
    timer.habitId = habit ? habit.id : timer.habitId;
    timer.habitName = habit ? habit.name : (timer.habitName || 'Focus Session');
    timer.habitIcon = habit ? habit.icon : (timer.habitIcon || '⏱️');
    timer.habitColor = habit ? habit.color : (timer.habitColor || '#6366f1');
    timer.mode = mode;
    timer.phase = 'work';
    timer.running = false;
    timer.elapsedSec = 0;
    timer.completed = false;
    timer.workMins = preset.workMins || 25;
    timer.breakMins = preset.breakMins || 5;

    if (mode === 'pomodoro') {
      timer.totalSec = timer.workMins * 60;
      timer.remainingSec = timer.totalSec;
    } else if (mode === 'countdown') {
      const targetMins = habit ? Math.max(1, Number(habit.targetValue) || 30) : 30;
      timer.totalSec = targetMins * 60;
      timer.remainingSec = timer.totalSec;
    } else {
      timer.totalSec = habit ? Math.max(1, Number(habit.targetValue) || 30) * 60 : 1800;
      timer.remainingSec = 0;
    }
    emit();
  }

  function stopInterval() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function tick() {
    if (timer.mode === 'stopwatch') {
      timer.elapsedSec += 1;
      emit();
      return;
    }

    if (timer.phase === 'work') {
      timer.elapsedSec += 1;
    }
    timer.remainingSec -= 1;

    if (timer.remainingSec <= 0) {
      timer.remainingSec = 0;
      playChime();
      if (timer.mode === 'pomodoro') {
        if (timer.phase === 'work') {
          timer.pomodoroCount += 1;
          timer.phase = 'break';
          timer.totalSec = timer.breakMins * 60;
          timer.remainingSec = timer.totalSec;
          if (HF.UI && HF.UI.toast) {
            HF.UI.toast('Pomodoro #' + timer.pomodoroCount + ' complete! Time for a ' + timer.breakMins + 'm break.', 'success');
          }
        } else {
          timer.phase = 'work';
          timer.totalSec = timer.workMins * 60;
          timer.remainingSec = timer.totalSec;
          timer.running = false;
          stopInterval();
          if (HF.UI && HF.UI.toast) {
            HF.UI.toast('Break finished — ready for the next focus sprint!', 'info');
          }
        }
      } else {
        timer.running = false;
        timer.completed = true;
        stopInterval();
        if (HF.UI && HF.UI.toast) {
          HF.UI.toast(timer.habitIcon + ' ' + timer.habitName + ' timer finished!', 'success');
        }
      }
    }
    emit();
  }

  function start() {
    if (!timer.habitId) return;
    if (timer.running) return;
    if (timer.completed && timer.mode === 'countdown') {
      timer.remainingSec = timer.totalSec;
      timer.completed = false;
    }
    timer.running = true;
    stopInterval();
    intervalId = setInterval(tick, 1000);
    emit();
  }

  function pause() {
    timer.running = false;
    stopInterval();
    emit();
  }

  function toggle() {
    if (timer.running) pause();
    else start();
  }

  function reset() {
    stopInterval();
    timer.running = false;
    timer.phase = 'work';
    timer.elapsedSec = 0;
    timer.completed = false;
    if (timer.mode === 'pomodoro') {
      timer.totalSec = timer.workMins * 60;
      timer.remainingSec = timer.totalSec;
    } else if (timer.mode === 'countdown') {
      timer.remainingSec = timer.totalSec;
    } else {
      timer.remainingSec = 0;
    }
    emit();
  }

  function setMode(mode) {
    if (!['countdown', 'pomodoro', 'stopwatch'].includes(mode)) return;
    const habit = HF.Store.getState().habits.find((h) => h.id === timer.habitId);
    configure(habit, mode);
  }

  function logElapsed(bonusMins) {
    if (!timer.habitId) return 0;
    const state = HF.Store.getState();
    const habit = state.habits.find((h) => h.id === timer.habitId);
    if (!habit) return 0;

    const sessionMins = typeof bonusMins === 'number'
      ? bonusMins
      : Math.max(1, Math.round(timer.elapsedSec / 60));

    const today = HF.todayStr();
    const existingVal = Number(state.logs[today]?.[habit.id]?.value) || 0;
    const nextVal = existingVal + sessionMins;

    HF.Store.logHabit(habit.id, today, { value: nextVal });
    timer.elapsedSec = 0;
    emit();
    return { logged: sessionMins, total: nextVal, target: habit.targetValue, habit };
  }

  function dismiss() {
    stopInterval();
    timer.habitId = null;
    timer.running = false;
    timer.elapsedSec = 0;
    emit();
  }

  function getSnapshot() {
    return Object.assign({}, timer);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  HF.Timer = {
    configure,
    start,
    pause,
    toggle,
    reset,
    setMode,
    logElapsed,
    dismiss,
    getSnapshot,
    subscribe,
  };
})(window);
