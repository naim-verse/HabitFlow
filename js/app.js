/**
 * Chhondo (ছন্দ) — App Router, Dynamic Color Theme Engine & 4-Tab Shell
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  let currentView = 'today'; // 'today' | 'manager' | 'analytics' | 'settings'
  let animateNextRender = false;

  // Clean 4-tab navigation (Profile lives inside Settings → Profile)
  const NAV_ITEMS = [
    { id: 'today', label: 'Today', icon: 'today' },
    { id: 'manager', label: 'Manager', icon: 'list' },
    { id: 'analytics', label: 'Analytics', icon: 'chart' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
  ];

  // ── Dynamic Color Palette Engine ─────────────────────────────────────
  function hexToRgb(hex) {
    const clean = String(hex || '#146337').replace('#', '');
    if (clean.length !== 6) return { r: 20, g: 99, b: 55 };
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  }

  function mixHex(hexA, hexB, weight) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const w = Math.max(0, Math.min(1, weight));
    const r = Math.round(a.r * (1 - w) + b.r * w);
    const g = Math.round(a.g * (1 - w) + b.g * w);
    const bl = Math.round(a.b * (1 - w) + b.b * w);
    return '#' + [r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function applyTheme(settings) {
    const isDark = settings && settings.theme === 'dark';
    const root = document.documentElement;
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');

    const presetId = (settings && settings.accentPreset) || 'emerald';
    let tokens;
    if (presetId === 'custom') {
      const base = /^#[0-9a-fA-F]{6}$/.test(settings.customAccent) ? settings.customAccent : '#146337';
      const rgb = hexToRgb(base);
      if (isDark) {
        const bright = mixHex(base, '#ffffff', 0.28);
        tokens = {
          accent: bright,
          hover: base,
          soft: 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.22)',
          text: mixHex(base, '#ffffff', 0.45),
          hm1: mixHex('#17241E', base, 0.35),
          hm2: mixHex('#17241E', base, 0.62),
          hm3: base,
          hm4: mixHex(base, '#ffffff', 0.32),
        };
      } else {
        tokens = {
          accent: base,
          hover: mixHex(base, '#000000', 0.18),
          soft: 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.12)',
          text: mixHex(base, '#000000', 0.15),
          hm1: mixHex('#E7EFE8', base, 0.28),
          hm2: mixHex('#E7EFE8', base, 0.56),
          hm3: base,
          hm4: mixHex(base, '#000000', 0.25),
        };
      }
    } else {
      const pal = HF.Schema.COLOR_PALETTES.find((p) => p.id === presetId) || HF.Schema.COLOR_PALETTES[0];
      tokens = isDark ? pal.dark : pal.light;
    }

    root.style.setProperty('--accent', tokens.accent);
    root.style.setProperty('--accent-hover', tokens.hover);
    root.style.setProperty('--accent-soft', tokens.soft);
    root.style.setProperty('--accent-text', tokens.text);
    root.style.setProperty('--hm-1', tokens.hm1);
    root.style.setProperty('--hm-2', tokens.hm2);
    root.style.setProperty('--hm-3', tokens.hm3);
    root.style.setProperty('--hm-4', tokens.hm4);

    if (global.AndroidBridge && typeof global.AndroidBridge.setStatusBarTheme === 'function') {
      global.AndroidBridge.setStatusBarTheme(isDark);
    }
  }

  function getSyncDotClass(fb) {
    if (!fb || !fb.signedIn) return '';
    if (fb.status === 'error') return 'error';
    if (fb.status === 'syncing' || fb.status === 'pending' || fb.status === 'offline') return 'pending';
    return 'online';
  }

  function openProfileShortcut() {
    currentView = 'settings';
    animateNextRender = true;
    renderSidebar();
    HF.SettingsView.openSubpage('profile');
  }

  function renderSidebar() {
    const state = HF.Store.getState();
    const today = HF.todayStr();
    const dayStats = HF.Analytics.getDayStats(state, today);
    const openTasks = state.tasks.filter((t) => !t.completed).length;
    const isDark = state.settings.theme === 'dark';
    const profile = state.profile || HF.Schema.createDefaultProfile();
    const fb = HF.FirebaseSync ? HF.FirebaseSync.getStatus() : { signedIn: false, status: 'disconnected' };
    const dotCls = getSyncDotClass(fb);
    const hasCustomName = Boolean(profile.name.trim());
    const profName = profile.name || 'Your Profile';
    const avatarHtml = profile.photoDataUrl
      ? '<img src="' + esc(profile.photoDataUrl) + '" alt="' + esc(profName) + '">'
      : (hasCustomName ? esc(profName.trim().charAt(0).toUpperCase()) : HF.icon('user', 16));

    const navHtml = NAV_ITEMS.map((item) => {
      let badge = '';
      if (item.id === 'today' && dayStats.scheduled > 0) {
        badge = '<span class="nav-badge">' + dayStats.rate + '%</span>';
      } else if (item.id === 'manager' && openTasks > 0) {
        badge = '<span class="nav-badge">' + openTasks + '</span>';
      }
      return (
        '<button type="button" class="nav-item' + (currentView === item.id ? ' active' : '') + '" data-nav="' + item.id + '">' +
          HF.icon(item.icon, 19) +
          '<span>' + item.label + '</span>' +
          badge +
        '</button>'
      );
    }).join('');

    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.innerHTML =
        '<div class="brand">' +
          '<div class="brand-mark"><img src="assets/chhondo-icon.png" class="brand-logo-img" alt="Chhondo logo"></div>' +
          '<div class="brand-text">' +
            '<div class="brand-title-row"><span class="brand-name">CHHONDO</span><span class="brand-bn-tag">ছন্দ</span></div>' +
            '<span class="brand-sub">Habits &amp; Tasks</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="sidebar-profile-card" id="sb-profile-btn">' +
          '<div class="avatar-circle">' + avatarHtml + '</div>' +
          '<div class="sidebar-profile-info">' +
            '<div class="sidebar-profile-name">' + esc(profName) + '</div>' +
            '<div class="sidebar-profile-sub">' +
              '<span class="sync-dot ' + dotCls + '" style="width:7px;height:7px"></span>' +
              '<span>' + (fb.signedIn ? 'Firebase synced' : 'Profile &amp; Sync') + '</span>' +
            '</div>' +
          '</div>' +
        '</button>' +
        '<nav class="sidebar-nav" aria-label="Main navigation">' + navHtml + '</nav>' +
        '<div class="sidebar-quick">' +
          '<button type="button" class="btn btn-primary btn-sm" id="sb-new-habit" style="width:100%">' + HF.icon('plus', 15) + ' New Habit</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="sb-new-task" style="width:100%">' + HF.icon('plus', 15) + ' New Task</button>' +
          '<button type="button" class="theme-toggle-btn" id="sb-theme-toggle">' +
            '<span style="display:flex;align-items:center;gap:8px">' + HF.icon(isDark ? 'moon' : 'sun', 15) + (isDark ? 'Dark' : 'Light') + '</span>' +
            '<span style="font-size:11px;color:var(--text-faint)">Switch</span>' +
          '</button>' +
        '</div>';

      sidebar.querySelectorAll('[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')));
      });
      sidebar.querySelector('#sb-profile-btn').addEventListener('click', openProfileShortcut);
      sidebar.querySelector('#sb-new-habit').addEventListener('click', () => HF.UI.openHabitModal());
      sidebar.querySelector('#sb-new-task').addEventListener('click', () => HF.UI.openTaskModal());
      sidebar.querySelector('#sb-theme-toggle').addEventListener('click', toggleTheme);
    }

    // Mobile topbar
    const topbar = document.getElementById('mobile-topbar');
    if (topbar) {
      topbar.innerHTML =
        '<div class="brand">' +
          '<div class="brand-mark"><img src="assets/chhondo-icon.png" class="brand-logo-img" alt="Chhondo logo"></div>' +
          '<div class="brand-text">' +
            '<div class="brand-title-row"><span class="brand-name">CHHONDO</span><span class="brand-bn-tag">ছন্দ</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="mobile-topbar-actions">' +
          '<button type="button" class="btn-icon sm" id="mob-theme-toggle" aria-label="Toggle theme">' + HF.icon(isDark ? 'sun' : 'moon', 18) + '</button>' +
          '<button type="button" class="topbar-avatar-btn" id="mob-profile-btn" aria-label="Open profile">' +
            avatarHtml +
            '<span class="sync-mini-dot ' + dotCls + '"></span>' +
          '</button>' +
          '<button type="button" class="btn btn-primary btn-xs" id="mob-add">' + HF.icon('plus', 14) + ' Add</button>' +
        '</div>';
      topbar.querySelector('#mob-theme-toggle').addEventListener('click', toggleTheme);
      topbar.querySelector('#mob-profile-btn').addEventListener('click', openProfileShortcut);
      topbar.querySelector('#mob-add').addEventListener('click', () => {
        if (currentView === 'manager' && HF.ManagerView && typeof HF.ManagerView.getTab === 'function' && HF.ManagerView.getTab() === 'tasks') {
          HF.UI.openTaskModal();
        } else {
          HF.UI.openHabitModal();
        }
      });
    }

    // Mobile bottom navigation (4 spacious tabs)
    const bnav = document.getElementById('mobile-bottomnav');
    if (bnav) {
      bnav.innerHTML = NAV_ITEMS.map((item) =>
        '<button type="button" class="bnav-item' + (currentView === item.id ? ' active' : '') + '" data-bnav="' + item.id + '">' +
          HF.icon(item.icon, 20) +
          '<span>' + item.label + '</span>' +
        '</button>'
      ).join('');
      bnav.querySelectorAll('[data-bnav]').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.getAttribute('data-bnav')));
      });
    }
  }

  function renderMain(preserveScroll) {
    const state = HF.Store.getState();
    const container = document.getElementById('main-content');
    if (!container) return;

    const prevScroll = preserveScroll ? window.scrollY : 0;

    if (currentView === 'today') HF.TodayView.render(container, state);
    else if (currentView === 'manager') HF.ManagerView.render(container, state);
    else if (currentView === 'analytics') HF.AnalyticsView.render(container, state);
    else if (currentView === 'settings') HF.SettingsView.render(container, state);

    if (animateNextRender) {
      const pageEl = container.querySelector('.page-container');
      if (pageEl) pageEl.classList.add('view-enter');
      animateNextRender = false;
    }

    if (preserveScroll) {
      window.scrollTo({ top: prevScroll, behavior: 'instant' });
    }
  }

  function navigate(viewId) {
    if (!NAV_ITEMS.some((n) => n.id === viewId)) return;
    currentView = viewId;
    if (viewId === 'settings' && HF.SettingsView && HF.SettingsView.openSubpage) {
      // Clicking Settings tab returns to grouped Settings hub
      HF.SettingsView.openSubpage(null);
    }
    animateNextRender = true;
    renderSidebar();
    renderMain(false);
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
    if (HF.FirebaseSync && typeof HF.FirebaseSync.init === 'function') {
      HF.FirebaseSync.init();
    }

    const state = HF.Store.getState();
    applyTheme(state.settings);
    animateNextRender = true;
    renderSidebar();
    renderMain(false);

    HF.Store.subscribe((nextState) => {
      applyTheme(nextState.settings);
      renderSidebar();
      renderMain(true);
    });

    if (HF.FirebaseSync && typeof HF.FirebaseSync.subscribe === 'function') {
      HF.FirebaseSync.subscribe(() => {
        renderSidebar();
        if (currentView === 'settings') renderMain(true);
      });
    }

    if (HF.Reminders && typeof HF.Reminders.subscribe === 'function') {
      HF.Reminders.subscribe(() => {
        if (currentView === 'settings') renderMain(true);
      });
    }
    HF.Reminders.start();

    if (HF.AppLock && typeof HF.AppLock.init === 'function') {
      HF.AppLock.init();
    }

    // Ask for notification permission on every launch until granted (waits if locked)
    if (HF.Reminders && typeof HF.Reminders.promptIfNeededOnLaunch === 'function') {
      setTimeout(() => HF.Reminders.promptIfNeededOnLaunch(), 1200);
    }

    // Silent OTA check for newer APK release
    if (HF.AppUpdater && typeof HF.AppUpdater.checkForUpdate === 'function') {
      setTimeout(() => HF.AppUpdater.checkForUpdate(true), 2500);
    }

    HF.Timer.subscribe(renderFloatingTimer);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        HF.UI.closeModal();
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        const search = document.querySelector('.search-input');
        if (search) { e.preventDefault(); search.focus(); }
      }
    });
  }

  HF.App = { init, navigate, toggleTheme, applyTheme };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
