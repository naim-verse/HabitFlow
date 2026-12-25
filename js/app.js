/**
 * HabitFlow — App Router, Shell Renderer, Floating Timer Pill & Keyboard Shortcuts
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  let currentView = 'today'; // 'today' | 'manager' | 'analytics' | 'settings'

  const NAV_ITEMS = [
    { id: 'today', label: 'Today', icon: 'today' },
    { id: 'manager', label: 'Manager', icon: 'list' },
    { id: 'analytics', label: 'Analytics', icon: 'chart' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
  ];

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (global.AndroidBridge && typeof global.AndroidBridge.setStatusBarTheme === 'function') {
      global.AndroidBridge.setStatusBarTheme(isDark);
    }
  }

  function renderSidebar() {
    const state = HF.Store.getState();
    const today = HF.todayStr();
    const dayStats = HF.Analytics.getDayStats(state, today);
    const openTasks = state.tasks.filter((t) => !t.completed).length;
    const isDark = state.settings.theme === 'dark';

    const navHtml = NAV_ITEMS.map((item) => {
      let badge = '';
      if (item.id === 'today') {
        badge = '<span class="nav-badge">' + dayStats.rate + '%</span>';
      } else if (item.id === 'manager' && openTasks > 0) {
        badge = '<span class="nav-badge">' + openTasks + '</span>';
      }
      return (
        '<button type="button" class="nav-item' + (currentView === item.id ? ' active' : '') + '" data-nav="' + item.id + '">' +
          HF.icon(item.icon, 18) +
          '<span>' + item.label + '</span>' +
          badge +
        '</button>'
      );
    }).join('');

    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.innerHTML =
        '<div class="brand">' +
          '<div class="brand-mark">H</div>' +
          '<div class="brand-text">' +
            '<span class="brand-name">HabitFlow</span>' +
            '<span class="brand-sub">Habits & Tasks</span>' +
          '</div>' +
        '</div>' +
        '<nav class="sidebar-nav" aria-label="Main navigation">' + navHtml + '</nav>' +
        '<div class="sidebar-quick">' +
          '<div class="sidebar-stat">' +
            '<span class="sidebar-stat-label">' + HF.icon('snowflake', 14) + ' Streak Freezes</span>' +
            '<span class="sidebar-stat-val">' + state.settings.streakFreezesAvailable + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="sb-new-habit" style="width:100%">' + HF.icon('plus', 15) + ' New Habit</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="sb-new-task" style="width:100%">' + HF.icon('plus', 15) + ' New Task</button>' +
          '<button type="button" class="theme-toggle-btn" id="sb-theme-toggle">' +
            '<span style="display:flex;align-items:center;gap:8px">' + HF.icon(isDark ? 'moon' : 'sun', 15) + (isDark ? 'Dark Mode' : 'Light Mode') + '</span>' +
            '<span style="font-size:11px;color:var(--text-faint)">Toggle</span>' +
          '</button>' +
        '</div>';

      sidebar.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')));
      });
      sidebar.querySelector('#sb-new-habit').addEventListener('click', () => HF.UI.openHabitModal());
      sidebar.querySelector('#sb-new-task').addEventListener('click', () => HF.UI.openTaskModal());
      sidebar.querySelector('#sb-theme-toggle').addEventListener('click', toggleTheme);
    }

    // Mobile topbar
    const topbar = document.getElementById('mobile-topbar');
    if (topbar) {
      topbar.innerHTML =
        '<div class="brand">' +
          '<div class="brand-mark" style="width:32px;height:32px;font-size:14px">H</div>' +
          '<div class="brand-text"><span class="brand-name" style="font-size:15px">HabitFlow</span></div>' +
        '</div>' +
        '<div class="mobile-topbar-actions">' +
          '<button type="button" class="btn-icon" id="mob-theme-toggle" aria-label="Toggle theme">' + HF.icon(isDark ? 'sun' : 'moon', 18) + '</button>' +
          '<button type="button" class="btn btn-primary btn-xs" id="mob-add">' + HF.icon('plus', 14) + ' Add</button>' +
        '</div>';
      topbar.querySelector('#mob-theme-toggle').addEventListener('click', toggleTheme);
      topbar.querySelector('#mob-add').addEventListener('click', () => HF.UI.openHabitModal());
    }

    // Mobile bottom navigation
    const bnav = document.getElementById('mobile-bottomnav');
    if (bnav) {
      bnav.innerHTML = NAV_ITEMS.map((item) =>
        '<button type="button" class="bnav-item' + (currentView === item.id ? ' active' : '') + '" data-bnav="' + item.id + '">' +
          HF.icon(item.icon, 19) +
          '<span>' + item.label + '</span>' +
        '</button>'
      ).join('');
      bnav.querySelectorAll('[data-bnav]').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.getAttribute('data-bnav')));
      });
    }
  }

  function renderMain() {
    const state = HF.Store.getState();
    const container = document.getElementById('main-content');
    if (!container) return;

    if (currentView === 'today') HF.TodayView.render(container, state);
    else if (currentView === 'manager') HF.ManagerView.render(container, state);
    else if (currentView === 'analytics') HF.AnalyticsView.render(container, state);
    else if (currentView === 'settings') HF.SettingsView.render(container, state);
  }

  function navigate(viewId) {
    if (!NAV_ITEMS.some((n) => n.id === viewId)) return;
    currentView = viewId;
    renderSidebar();
    renderMain();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function toggleTheme() {
    const cur = HF.Store.getState().settings.theme;
    HF.Store.updateSettings({ theme: cur === 'dark' ? 'light' : 'dark' });
  }

  function renderFloatingTimer(snap) {
    const host = document.getElementById('floating-timer-root');
    if (!host) return;
    if (!snap.habitId || (!snap.running && snap.elapsedSec === 0)) {
      host.innerHTML = '';
      return;
    }

    const clockSec = snap.mode === 'stopwatch' ? snap.elapsedSec : snap.remainingSec;
    const existing = host.querySelector('#hf-floating-pill');

    if (existing) {
      // Targeted lightweight DOM update (no re-create every tick)
      existing.querySelector('.ft-clock').textContent = HF.formatDuration(clockSec);
      existing.querySelector('.ft-dot').style.opacity = snap.running ? '1' : '0.3';
      existing.querySelector('#ft-toggle').innerHTML = HF.icon(snap.running ? 'pause' : 'play', 14);
      return;
    }

    host.innerHTML =
      '<div class="floating-timer" id="hf-floating-pill">' +
        '<span class="live-dot ft-dot" style="opacity:' + (snap.running ? '1' : '0.3') + '"></span>' +
        '<span style="font-size:15px">' + esc(snap.habitIcon) + '</span>' +
        '<button type="button" class="ft-name" id="ft-expand" title="Open timer">' + esc(snap.habitName) + '</button>' +
        '<span class="ft-clock">' + HF.formatDuration(clockSec) + '</span>' +
        '<button type="button" class="btn-icon sm" id="ft-toggle" aria-label="Pause or resume">' + HF.icon(snap.running ? 'pause' : 'play', 14) + '</button>' +
        '<button type="button" class="btn-icon sm" id="ft-close" aria-label="Dismiss timer">' + HF.icon('x', 13) + '</button>' +
      '</div>';

    host.querySelector('#ft-expand').addEventListener('click', () => {
      const h = HF.Store.getState().habits.find((x) => x.id === snap.habitId);
      HF.UI.openTimerModal(h);
    });
    host.querySelector('#ft-toggle').addEventListener('click', () => HF.Timer.toggle());
    host.querySelector('#ft-close').addEventListener('click', () => HF.Timer.dismiss());
  }

  function init() {
    const state = HF.Store.getState();
    applyTheme(state.settings.theme);
    renderSidebar();
    renderMain();

    // React to store changes
    HF.Store.subscribe((nextState) => {
      applyTheme(nextState.settings.theme);
      renderSidebar();
      renderMain();
    });

    // React to timer ticks without re-rendering main views
    HF.Timer.subscribe(renderFloatingTimer);

    // Start reminder checker
    HF.Reminders.start();

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        HF.UI.closeModal();
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        const search = document.querySelector('.search-input');
        if (search) {
          e.preventDefault();
          search.focus();
        }
      }
    });
  }

  HF.App = { init, navigate, toggleTheme };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
