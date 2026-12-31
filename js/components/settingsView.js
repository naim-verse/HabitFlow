/**
 * Chhondo (ছন্দ) — Categorized Settings Hub & Sub-Pages (TickOff-style)
 * Sub-pages:
 *   null          -> Clean grouped menu cards
 *   'profile'     -> User Profile & Avatar upload
 *   'firebase'    -> Firebase Config, Auth, Firestore Sync, Setup Guide & Admin Push Panel
 *   'theme'       -> Light/Dark Mode, 7 Color Palettes & Custom Hex Picker
 *   'categories'  -> Create, edit, recolor & delete custom categories
 *   'rearrange'   -> Reorder Habits & Tasks (↑/↓ buttons + drag-and-drop)
 *   'general'     -> Gamification, Week Start, Streak Freezes & Rest Days
 *   'reminders'   -> Native Zero-Delay Alarms, Permissions, Battery & Test Push
 *   'archive'     -> Archived habits restore/delete
 *   'data'        -> JSON/CSV Export & Import, Load Sample Data, Clear All
 *   'howto'       -> Learn How to Use Chhondo
 *   'about'       -> App info & Developer Info placeholder
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  const viewState = {
    subpage: null,
    rearrangeTab: 'habits', // 'habits' | 'tasks'
    authTab: 'signin', // 'signin' | 'signup'
    fbSetupOpen: false,
    newCatColor: '#146337',
    adminUsers: [],
    adminPushes: [],
    adminLoaded: false,
    adminLoading: false,
    adminError: '',
  };

  function openSubpage(id) {
    viewState.subpage = id || null;
    const container = document.getElementById('main-content');
    if (container) {
      render(container, HF.Store.getState());
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function goBack() {
    openSubpage(null);
  }

  function isInSubpage() {
    return Boolean(viewState.subpage);
  }

  function renderSubpageHeader(title, rightHtml) {
    return (
      '<div class="subpage-header">' +
        '<button type="button" class="back-btn" id="set-back-btn" aria-label="Back to Settings">' +
          HF.icon('chevLeft', 20) +
        '</button>' +
        '<h1 class="page-title" style="flex:1">' + esc(title) + '</h1>' +
        (rightHtml || '') +
      '</div>'
    );
  }

  function menuRowHtml(id, iconName, label, meta, iconTone) {
    const toneCls = iconTone ? ' ' + iconTone : '';
    return (
      '<button type="button" class="settings-menu-row" data-sub="' + id + '">' +
        '<span class="settings-menu-icon' + toneCls + '">' + HF.icon(iconName, 18) + '</span>' +
        '<span class="settings-menu-label">' + esc(label) + '</span>' +
        (meta ? '<span class="settings-menu-meta">' + esc(meta) + '</span>' : '') +
        '<span class="settings-menu-chev">' + HF.icon('chevRight', 18) + '</span>' +
      '</button>'
    );
  }

  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported image format.'));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function formatRelativeTime(isoOrMs) {
    if (!isoOrMs) return 'Never';
    const d = new Date(isoOrMs);
    if (isNaN(d.getTime())) return 'Recently';
    const sec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (sec < 60) return 'Just now';
    if (sec < 3600) return Math.floor(sec / 60) + 'm ago';
    if (sec < 86400) return Math.floor(sec / 3600) + 'h ago';
    return d.toLocaleDateString();
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => HF.UI.toast(successMsg || 'Copied!', 'success'))
        .catch(() => HF.UI.toast('Copy failed — please select & copy manually.', 'warning'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        HF.UI.toast(successMsg || 'Copied!', 'success');
      } catch (_e) {
        HF.UI.toast('Select & copy manually.', 'warning');
      }
      document.body.removeChild(ta);
    }
  }

  // ── MAIN GROUPED MENU ────────────────────────────────────────────────
  function renderMainMenu(container, state) {
    const p = state.profile || HF.Schema.createDefaultProfile();
    const s = state.settings;
    const fb = HF.FirebaseSync ? HF.FirebaseSync.getStatus() : { signedIn: false, isAdmin: false };
    const notif = HF.Reminders ? HF.Reminders.getStatus() : { scheduledCount: 0 };
    const lockCfg = HF.AppLock ? HF.AppLock.getConfig() : { enabled: false };
    const archivedCount = state.habits.filter((h) => h.archived).length;
    const catCount = (state.categories || []).length;
    const pal = HF.Schema.COLOR_PALETTES.find((x) => x.id === s.accentPreset);
    const themeMeta = (s.theme === 'dark' ? 'Dark' : 'Light') + ' · ' + (pal ? pal.name : 'Custom');

    container.innerHTML =
      '<div class="page-container">' +
        '<div class="page-header"><h1 class="page-title">Settings</h1></div>' +

        '<div>' +
          '<div class="settings-group-label">Account &amp; Cloud</div>' +
          '<div class="settings-group-card">' +
            menuRowHtml('profile', 'user', 'Profile', p.name || 'Set up') +
            menuRowHtml('firebase', 'cloud', 'Cloud Sync', fb.signedIn ? 'Synced' : 'Sign in', fb.signedIn ? '' : 'info') +
            (fb.isAdmin ? menuRowHtml('admin', 'shield', 'Admin Center', 'Owner', 'gold') : '') +
          '</div>' +
        '</div>' +

        '<div>' +
          '<div class="settings-group-label">Personalize</div>' +
          '<div class="settings-group-card">' +
            menuRowHtml('theme', 'palette', 'Theme & Colors', themeMeta, 'gold') +
            menuRowHtml('categories', 'tag', 'Categories', catCount + '') +
            menuRowHtml('rearrange', 'reorder', 'Rearrange', 'Order') +
          '</div>' +
        '</div>' +

        '<div>' +
          '<div class="settings-group-label">Preferences</div>' +
          '<div class="settings-group-card">' +
            menuRowHtml('general', 'sliders', 'General') +
            menuRowHtml('reminders', 'bell', 'Reminders & Audio', notif.scheduledCount + ' on') +
            menuRowHtml('applock', 'lock', 'App Lock', lockCfg.enabled ? 'On' : 'Off') +
            menuRowHtml('archive', 'archive', 'Archive', archivedCount > 0 ? archivedCount + '' : '') +
          '</div>' +
        '</div>' +

        '<div>' +
          '<div class="settings-group-label">Data &amp; Help</div>' +
          '<div class="settings-group-card">' +
            menuRowHtml('data', 'database', 'Data & Backup') +
            menuRowHtml('howto', 'helpCircle', 'Learn How to Use', '', 'info') +
            menuRowHtml('about', 'info', 'About', 'v3.1.0') +
          '</div>' +
        '</div>' +
      '</div>';

    container.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => openSubpage(btn.getAttribute('data-sub')));
    });
  }

  // ── 1. PROFILE ───────────────────────────────────────────────────────
  function renderProfile(container, state) {
    const profile = state.profile || HF.Schema.createDefaultProfile();
    const insights = HF.Analytics.getHabitInsights(state, HF.todayStr());
    const activeHabits = state.habits.filter((h) => !h.archived).length;
    const hasName = Boolean(profile.name.trim());
    const displayName = profile.name || 'Your Profile';
    const avatarHtml = profile.photoDataUrl
      ? '<img src="' + esc(profile.photoDataUrl) + '" alt="' + esc(displayName) + '">'
      : (hasName ? esc(displayName.trim().charAt(0).toUpperCase()) : HF.icon('user', 34));

    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Profile') +
        '<section class="profile-hero">' +
          '<div class="profile-hero-top">' +
            '<div class="avatar-upload-wrap">' +
              '<div class="avatar-circle lg">' + avatarHtml + '</div>' +
              '<button type="button" class="avatar-upload-btn" id="prof-photo-btn" aria-label="Upload photo">' + HF.icon('camera', 14) + '</button>' +
              '<input type="file" id="prof-photo-input" accept="image/*" style="display:none">' +
            '</div>' +
            '<div class="profile-identity">' +
              '<div class="profile-name">' + esc(displayName) + '</div>' +
              (profile.email ? '<div class="profile-email">' + esc(profile.email) + '</div>' : '') +
              (profile.bio ? '<div class="profile-bio">' + esc(profile.bio) + '</div>' : '') +
              (profile.dailyGoalNote ? '<div class="profile-mantra">✨ ' + esc(profile.dailyGoalNote) + '</div>' : '') +
              (profile.photoDataUrl
                ? '<button type="button" class="btn btn-ghost btn-xs" id="prof-photo-remove" style="color:var(--danger);padding-left:0;width:fit-content">Remove photo</button>'
                : '') +
            '</div>' +
          '</div>' +
          '<div class="profile-stats-grid">' +
            '<div class="profile-stat-tile"><div class="profile-stat-val">' + activeHabits + '</div><div class="profile-stat-lbl">Habits</div></div>' +
            '<div class="profile-stat-tile"><div class="profile-stat-val">' + insights.summary.allTimeCheckIns + '</div><div class="profile-stat-lbl">Check-Ins</div></div>' +
            '<div class="profile-stat-tile"><div class="profile-stat-val">' + insights.summary.bestAllTimeStreak + 'd</div><div class="profile-stat-lbl">Best Streak</div></div>' +
            '<div class="profile-stat-tile"><div class="profile-stat-val" style="font-size:13px;padding-top:3px">' + esc(HF.formatDateDisplay(profile.joinedAt, 'shortYear')) + '</div><div class="profile-stat-lbl">Joined</div></div>' +
          '</div>' +
        '</section>' +

        '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<div class="form-row">' +
            '<div class="form-group">' +
              '<label class="form-label" for="prof-name">Name</label>' +
              '<input id="prof-name" class="form-input" type="text" placeholder="Your name" value="' + esc(profile.name) + '">' +
            '</div>' +
            '<div class="form-group">' +
              '<label class="form-label" for="prof-email">Email</label>' +
              '<input id="prof-email" class="form-input" type="email" placeholder="you@gmail.com" value="' + esc(profile.email) + '">' +
            '</div>' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="prof-bio">Bio</label>' +
            '<input id="prof-bio" class="form-input" type="text" placeholder="A short line about you" value="' + esc(profile.bio) + '">' +
          '</div>' +
          '<div class="form-group">' +
            '<label class="form-label" for="prof-mantra">Daily Focus</label>' +
            '<input id="prof-mantra" class="form-input" type="text" placeholder="e.g., Small steps every day" value="' + esc(profile.dailyGoalNote) + '">' +
          '</div>' +
          '<div style="display:flex;justify-content:flex-end">' +
            '<button type="button" class="btn btn-primary btn-sm" id="prof-save-btn">Save Profile</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    const photoInput = container.querySelector('#prof-photo-input');
    container.querySelector('#prof-photo-btn').addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', () => {
      const f = photoInput.files && photoInput.files[0];
      if (!f) return;
      compressAvatarFile(f)
        .then((url) => { HF.Store.updateProfile({ photoDataUrl: url }); HF.UI.toast('Photo updated!', 'success'); })
        .catch((e) => HF.UI.toast(e.message, 'error'));
      photoInput.value = '';
    });
    const rem = container.querySelector('#prof-photo-remove');
    if (rem) rem.addEventListener('click', () => { HF.Store.updateProfile({ photoDataUrl: '' }); HF.UI.toast('Photo removed.', 'info'); });
    container.querySelector('#prof-save-btn').addEventListener('click', () => {
      HF.Store.updateProfile({
        name: container.querySelector('#prof-name').value.trim(),
        email: container.querySelector('#prof-email').value.trim(),
        bio: container.querySelector('#prof-bio').value.trim(),
        dailyGoalNote: container.querySelector('#prof-mantra').value.trim(),
      });
      HF.UI.toast('Profile saved!', 'success');
    });
  }

  // ── 2. FIREBASE & ADMIN PUSH ─────────────────────────────────────────
  function loadAdminDataIfNeeded(container) {
    if (!HF.FirebaseSync || !HF.FirebaseSync.isAdmin() || viewState.adminLoaded || viewState.adminLoading) return;
    viewState.adminLoading = true;
    viewState.adminError = '';
    Promise.all([
      HF.FirebaseSync.fetchAllUsers(),
      HF.FirebaseSync.fetchRecentPushes(),
    ])
      .then(([users, pushes]) => {
        viewState.adminUsers = users;
        viewState.adminPushes = pushes;
        viewState.adminLoaded = true;
        viewState.adminLoading = false;
        if (viewState.subpage === 'admin') render(container, HF.Store.getState());
      })
      .catch((err) => {
        viewState.adminError = err.message || 'Could not load admin data.';
        viewState.adminLoading = false;
        if (viewState.subpage === 'admin') render(container, HF.Store.getState());
      });
  }

  function renderFirebase(container) {
    const fb = HF.FirebaseSync.getStatus();

    let statusLabel = 'Not Connected';
    let statusCls = '';
    let dotCls = '';
    if (fb.signedIn) {
      if (fb.status === 'syncing') { statusLabel = 'Syncing...'; statusCls = 'connected'; dotCls = 'pending'; }
      else if (fb.status === 'pending') { statusLabel = 'Auto-sync pending...'; statusCls = 'connected'; dotCls = 'pending'; }
      else if (fb.status === 'offline') { statusLabel = 'Offline'; statusCls = 'offline'; dotCls = 'pending'; }
      else if (fb.status === 'error') { statusLabel = 'Sync Error'; statusCls = 'error'; dotCls = 'error'; }
      else { statusLabel = 'Synced with Cloud'; statusCls = 'connected'; dotCls = 'online'; }
    }

    const bodyHtml = fb.signedIn
      ? '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<div class="sync-banner ' + statusCls + '">' +
            '<div class="sync-status-row">' +
              '<span class="sync-dot ' + dotCls + '"></span>' +
              '<div style="min-width:0">' +
                '<div style="font-size:14.5px;font-weight:700">' + esc(statusLabel) + '</div>' +
                '<div style="font-size:12.5px;color:var(--text-muted)">' + esc(fb.email) + ' · Last: ' + esc(formatRelativeTime(fb.lastSyncedAt)) + '</div>' +
                (fb.lastError ? '<div style="font-size:12px;color:var(--danger);margin-top:2px">' + esc(fb.lastError) + '</div>' : '') +
              '</div>' +
            '</div>' +
            '<button type="button" class="btn btn-secondary btn-xs" id="fb-signout">Sign Out</button>' +
          '</div>' +
          '<div class="setting-row" style="padding:4px 0">' +
            '<div><div class="setting-title">Auto-Sync</div><div class="setting-desc">Automatically back up your data online.</div></div>' +
            '<label class="switch' + (fb.autoSync ? ' checked' : '') + '"><input type="checkbox" id="fb-autosync"' + (fb.autoSync ? ' checked' : '') + '><span class="switch-knob"></span></label>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-primary btn-sm" id="fb-backup-now">' + HF.icon('upload', 15) + ' Sync Now</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="fb-restore-now">' + HF.icon('download', 15) + ' Restore Backup</button>' +
          '</div>' +
        '</section>'
      : '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<p style="font-size:13.5px;color:var(--text-muted)">Sign in to automatically back up your habits, tasks &amp; progress safely to the cloud.</p>' +
          '<div class="segmented" style="width:fit-content">' +
            '<button type="button" class="seg-btn' + (viewState.authTab === 'signin' ? ' active' : '') + '" data-fb-tab="signin">Sign In</button>' +
            '<button type="button" class="seg-btn' + (viewState.authTab === 'signup' ? ' active' : '') + '" data-fb-tab="signup">Create Account</button>' +
          '</div>' +
          (viewState.authTab === 'signup'
            ? '<div class="form-group"><label class="form-label" for="fb-name">Name</label><input id="fb-name" class="form-input" type="text" placeholder="Your name"></div>'
            : '') +
          '<div class="form-group"><label class="form-label" for="fb-email">Email</label><input id="fb-email" class="form-input" type="email" placeholder="you@gmail.com"></div>' +
          '<div class="form-group"><label class="form-label" for="fb-pass">Password</label><input id="fb-pass" class="form-input" type="password" placeholder="Minimum 6 characters"></div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-primary btn-sm" id="fb-auth-submit">' + (viewState.authTab === 'signup' ? 'Create Account' : 'Sign In') + '</button>' +
            (viewState.authTab === 'signin' ? '<button type="button" class="btn btn-ghost btn-xs" id="fb-forgot">Forgot password?</button>' : '') +
          '</div>' +
        '</section>';

    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Cloud Sync') +
        bodyHtml +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);

    container.querySelectorAll('[data-fb-tab]').forEach((b) => {
      b.addEventListener('click', () => { viewState.authTab = b.getAttribute('data-fb-tab'); render(container, HF.Store.getState()); });
    });

    const authBtn = container.querySelector('#fb-auth-submit');
    if (authBtn) {
      authBtn.addEventListener('click', () => {
        const email = container.querySelector('#fb-email').value.trim();
        const pass = container.querySelector('#fb-pass').value;
        const name = container.querySelector('#fb-name')?.value.trim() || '';
        if (!email || !pass) { HF.UI.toast('Enter email and password.', 'warning'); return; }
        authBtn.disabled = true;
        const p = viewState.authTab === 'signup'
          ? HF.FirebaseSync.signUp(email, pass, name)
          : HF.FirebaseSync.signIn(email, pass);
        p.then(() => {
          viewState.adminLoaded = false;
          HF.UI.toast(viewState.authTab === 'signup' ? 'Account created & synced!' : 'Signed in!', 'success');
        }).catch((e) => {
          authBtn.disabled = false;
          HF.UI.toast(e.message, 'error');
        });
      });
    }

    const forgotBtn = container.querySelector('#fb-forgot');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', () => {
        const email = container.querySelector('#fb-email').value.trim();
        if (!email) { HF.UI.toast('Enter your email first.', 'warning'); return; }
        HF.FirebaseSync.sendPasswordReset(email)
          .then(() => HF.UI.toast('Password reset email sent!', 'success'))
          .catch((e) => HF.UI.toast(e.message, 'error'));
      });
    }

    const signOutBtn = container.querySelector('#fb-signout');
    if (signOutBtn) {
      signOutBtn.addEventListener('click', () => {
        HF.UI.confirmDialog('Sign Out', 'Sign out from Cloud Sync on this device?', 'Sign Out', () => {
          HF.FirebaseSync.signOut();
          viewState.adminLoaded = false;
          viewState.adminUsers = [];
          viewState.adminPushes = [];
          HF.UI.toast('Signed out.', 'info');
        }, false);
      });
    }

    const autoEl = container.querySelector('#fb-autosync');
    if (autoEl) autoEl.addEventListener('change', (e) => HF.FirebaseSync.saveProjectConfig({ autoSync: e.target.checked }));

    const bakBtn = container.querySelector('#fb-backup-now');
    if (bakBtn) bakBtn.addEventListener('click', () => HF.FirebaseSync.backupNow(false));

    const resBtn = container.querySelector('#fb-restore-now');
    if (resBtn) {
      resBtn.addEventListener('click', () => {
        HF.UI.confirmDialog('Restore Backup', 'Replace local data with your saved cloud backup?', 'Restore', () => {
          HF.FirebaseSync.restoreFromCloud()
            .then((sum) => HF.UI.toast('Restored ' + sum.habits + ' habits & ' + sum.tasks + ' tasks!', 'success'))
            .catch((e) => HF.UI.toast(e.message, 'error'));
        }, false);
      });
    }
  }

  // ── 2B. ADMIN CENTER (Hidden unless signed in as Owner Admin Gmail) ──
  function renderAdmin(container) {
    const fb = HF.FirebaseSync.getStatus();
    if (!fb.isAdmin) {
      goBack();
      return;
    }

    const localVer = HF.AppUpdater ? HF.AppUpdater.getCurrentVersion() : { code: 6, name: '3.1.0' };

    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Admin Center', '<span class="pill pill-accent">Owner</span>') +

        '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<div class="card-header" style="margin-bottom:0">' +
            '<div><h2 class="card-title">' + HF.icon('send', 18) + ' Send Push Notification</h2></div>' +
            '<button type="button" class="btn btn-secondary btn-xs" id="fb-admin-refresh">' + HF.icon('refresh', 13) + ' Refresh</button>' +
          '</div>' +
          (viewState.adminError ? '<div style="font-size:12.5px;color:var(--danger)">' + esc(viewState.adminError) + '</div>' : '') +
          '<div class="form-group">' +
            '<label class="form-label" for="fb-push-target">Send To</label>' +
            '<select id="fb-push-target" class="form-select">' +
              '<option value="all">All Users (' + viewState.adminUsers.length + ')</option>' +
              viewState.adminUsers.map((u) =>
                '<option value="' + esc(u.email) + '">' + esc((u.displayName || 'User') + ' · ' + u.email) + '</option>'
              ).join('') +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label class="form-label" for="fb-push-title">Title</label><input id="fb-push-title" class="form-input" type="text" placeholder="e.g., New Update Available!"></div>' +
          '<div class="form-group"><label class="form-label" for="fb-push-body">Message</label><textarea id="fb-push-body" class="form-textarea" style="min-height:64px" placeholder="Write your message..."></textarea></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="fb-push-send" style="width:fit-content">' + HF.icon('send', 14) + ' Send Notification</button>' +
          (viewState.adminPushes.length
            ? '<div style="display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed var(--border)">' +
                '<div class="form-label">Recent Sent</div>' +
                viewState.adminPushes.slice(0, 5).map((m) =>
                  '<div class="broadcast-item">' +
                    '<div style="display:flex;justify-content:space-between;gap:8px;font-size:13.5px;font-weight:700"><span>' + esc(m.title) + '</span><span class="pill">' + esc(m.target) + '</span></div>' +
                    '<div style="font-size:12.5px;color:var(--text-muted)">' + esc(m.body) + ' · ' + esc(formatRelativeTime(m.createdAt)) + '</div>' +
                  '</div>'
                ).join('') +
              '</div>'
            : '') +
        '</section>' +

        '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<div class="card-header" style="margin-bottom:0">' +
            '<div><h2 class="card-title">' + HF.icon('downloadCloud', 18) + ' Publish In-App Update</h2><p class="card-desc">Current app: v' + esc(localVer.name) + ' (code ' + localVer.code + ')</p></div>' +
          '</div>' +
          '<div class="form-row">' +
            '<div class="form-group"><label class="form-label" for="upd-ver-name">Version Name</label><input id="upd-ver-name" class="form-input" type="text" placeholder="3.2.0"></div>' +
            '<div class="form-group"><label class="form-label" for="upd-ver-code">Version Code</label><input id="upd-ver-code" class="form-input" type="number" placeholder="' + (localVer.code + 1) + '"></div>' +
          '</div>' +
          '<div class="form-group"><label class="form-label" for="upd-url">Direct APK Download URL</label><input id="upd-url" class="form-input" type="url" placeholder="https://.../Chhondo.apk"></div>' +
          '<div class="form-group"><label class="form-label" for="upd-notes">Release Notes</label><textarea id="upd-notes" class="form-textarea" style="min-height:64px" placeholder="What\'s new in this update..."></textarea></div>' +
          '<div class="setting-row" style="padding:2px 0">' +
            '<div><div class="setting-title">Force Update</div><div class="setting-desc">Hide "Later" button for older versions.</div></div>' +
            '<label class="switch" id="upd-force-sw"><input type="checkbox" id="upd-force"><span class="switch-knob"></span></label>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-primary btn-sm" id="upd-publish-btn">Publish Update</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="upd-load-live">Load Live</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);

    const refAdmin = container.querySelector('#fb-admin-refresh');
    if (refAdmin) {
      refAdmin.addEventListener('click', () => {
        viewState.adminLoaded = false;
        loadAdminDataIfNeeded(container);
      });
    }

    const sendBtn = container.querySelector('#fb-push-send');
    if (sendBtn) {
      sendBtn.addEventListener('click', () => {
        const target = container.querySelector('#fb-push-target').value;
        const title = container.querySelector('#fb-push-title').value.trim();
        const body = container.querySelector('#fb-push-body').value.trim();
        sendBtn.disabled = true;
        HF.FirebaseSync.sendAdminPush({ target, title, body })
          .then(() => {
            HF.UI.toast('Push notification sent!', 'success');
            viewState.adminLoaded = false;
            loadAdminDataIfNeeded(container);
          })
          .catch((e) => {
            sendBtn.disabled = false;
            HF.UI.toast(e.message, 'error');
          });
      });
    }

    const forceChk = container.querySelector('#upd-force');
    const forceSw = container.querySelector('#upd-force-sw');
    forceChk.addEventListener('change', () => forceSw.classList.toggle('checked', forceChk.checked));

    container.querySelector('#upd-load-live').addEventListener('click', () => {
      HF.AppUpdater.fetchLatestRelease()
        .then((rel) => {
          if (!rel) { HF.UI.toast('No live release published yet.', 'info'); return; }
          container.querySelector('#upd-ver-name').value = rel.versionName;
          container.querySelector('#upd-ver-code').value = rel.versionCode;
          container.querySelector('#upd-url').value = rel.downloadUrl;
          container.querySelector('#upd-notes').value = rel.releaseNotes;
          forceChk.checked = rel.forceUpdate;
          forceSw.classList.toggle('checked', rel.forceUpdate);
          HF.UI.toast('Loaded live release!', 'success');
        })
        .catch((e) => HF.UI.toast(e.message, 'error'));
    });

    container.querySelector('#upd-publish-btn').addEventListener('click', () => {
      const btn = container.querySelector('#upd-publish-btn');
      btn.disabled = true;
      HF.FirebaseSync.publishAppRelease({
        versionName: container.querySelector('#upd-ver-name').value.trim(),
        versionCode: Number(container.querySelector('#upd-ver-code').value) || 0,
        downloadUrl: container.querySelector('#upd-url').value.trim(),
        releaseNotes: container.querySelector('#upd-notes').value.trim(),
        forceUpdate: forceChk.checked,
      })
        .then(() => { btn.disabled = false; HF.UI.toast('Update published! Users will be prompted on launch.', 'success'); })
        .catch((e) => { btn.disabled = false; HF.UI.toast(e.message, 'error'); });
    });

    loadAdminDataIfNeeded(container);
  }

  // ── 2C. APP LOCK ─────────────────────────────────────────────────────
  function renderAppLock(container) {
    const cfg = HF.AppLock ? HF.AppLock.getConfig() : { enabled: false, timeoutSec: 0, useDeviceAuth: false };
    const hasBio = HF.AppLock && HF.AppLock.hasDeviceLock();

    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('App Lock') +
        '<section class="card">' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">4-Digit PIN Lock</div><div class="setting-desc">Protect your habits &amp; tasks from unauthorized access.</div></div>' +
            '<label class="switch' + (cfg.enabled ? ' checked' : '') + '"><input type="checkbox" id="lock-enable-toggle"' + (cfg.enabled ? ' checked' : '') + '><span class="switch-knob"></span></label>' +
          '</div>' +
          (cfg.enabled
            ? '<div class="setting-row">' +
                '<div><div class="setting-title">Change PIN</div></div>' +
                '<button type="button" class="btn btn-secondary btn-xs" id="lock-change-pin">Change</button>' +
              '</div>' +
              '<div class="setting-row">' +
                '<div><div class="setting-title">Auto-Lock</div></div>' +
                '<select id="lock-timeout" class="select-input">' +
                  '<option value="0"' + (cfg.timeoutSec === 0 ? ' selected' : '') + '>Immediately</option>' +
                  '<option value="60"' + (cfg.timeoutSec === 60 ? ' selected' : '') + '>After 1 min</option>' +
                  '<option value="300"' + (cfg.timeoutSec === 300 ? ' selected' : '') + '>After 5 min</option>' +
                '</select>' +
              '</div>' +
              (hasBio
                ? '<div class="setting-row">' +
                    '<div><div class="setting-title">Fingerprint / Device Unlock</div></div>' +
                    '<label class="switch' + (cfg.useDeviceAuth ? ' checked' : '') + '"><input type="checkbox" id="lock-bio-toggle"' + (cfg.useDeviceAuth ? ' checked' : '') + '><span class="switch-knob"></span></label>' +
                  '</div>'
                : '') +
              '<div class="setting-row">' +
                '<div><div class="setting-title">Test Lock Screen</div></div>' +
                '<button type="button" class="btn btn-primary btn-xs" id="lock-now-btn">' + HF.icon('lock', 13) + ' Lock Now</button>' +
              '</div>'
            : '') +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelector('#lock-enable-toggle').addEventListener('change', (e) => {
      if (e.target.checked) {
        e.target.checked = false; // only enable after PIN confirmed
        HF.AppLock.openPinSetupModal('enable', () => {
          HF.UI.toast('App Lock enabled!', 'success');
          render(container, HF.Store.getState());
        });
      } else {
        e.target.checked = true; // only disable after PIN verified
        HF.AppLock.openPinSetupModal('disable', () => {
          HF.UI.toast('App Lock disabled.', 'info');
          render(container, HF.Store.getState());
        });
      }
    });

    const chg = container.querySelector('#lock-change-pin');
    if (chg) {
      chg.addEventListener('click', () => HF.AppLock.openPinSetupModal('change', () => HF.UI.toast('PIN updated!', 'success')));
    }
    const to = container.querySelector('#lock-timeout');
    if (to) {
      to.addEventListener('change', (e) => HF.AppLock.setOptions({ timeoutSec: Number(e.target.value) || 0 }));
    }
    const bio = container.querySelector('#lock-bio-toggle');
    if (bio) {
      bio.addEventListener('change', (e) => {
        HF.AppLock.setOptions({ useDeviceAuth: e.target.checked });
        render(container, HF.Store.getState());
      });
    }
    const nowBtn = container.querySelector('#lock-now-btn');
    if (nowBtn) nowBtn.addEventListener('click', () => HF.AppLock.lockNow());
  }

  // ── 3. THEME & COLORS ────────────────────────────────────────────────
  function renderTheme(container, state) {
    const s = state.settings;
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Theme & Colors') +
        '<section class="card">' +
          '<div class="setting-row" style="padding:0">' +
            '<div><div class="setting-title">Appearance</div><div class="setting-desc">Light or Dark mode</div></div>' +
            '<div class="segmented">' +
              '<button type="button" class="seg-btn' + (s.theme === 'light' ? ' active' : '') + '" data-theme-set="light">' + HF.icon('sun', 14) + ' Light</button>' +
              '<button type="button" class="seg-btn' + (s.theme === 'dark' ? ' active' : '') + '" data-theme-set="dark">' + HF.icon('moon', 14) + ' Dark</button>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<div class="setting-title">Color Combination</div>' +
          '<div class="palette-grid">' +
            HF.Schema.COLOR_PALETTES.map((p) =>
              '<button type="button" class="palette-card' + (s.accentPreset === p.id ? ' selected' : '') + '" data-pal="' + p.id + '">' +
                '<span class="palette-dot" style="background:' + p.swatch + '"></span>' +
                '<span>' + esc(p.name) + '</span>' +
              '</button>'
            ).join('') +
            '<label class="palette-card' + (s.accentPreset === 'custom' ? ' selected' : '') + '" style="cursor:pointer">' +
              '<input type="color" id="custom-accent-picker" value="' + esc(s.customAccent || '#146337') + '" style="width:26px;height:26px;border:0;background:none;padding:0;cursor:pointer">' +
              '<span>Custom</span>' +
            '</label>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelectorAll('[data-theme-set]').forEach((b) => {
      b.addEventListener('click', () => HF.Store.updateSettings({ theme: b.getAttribute('data-theme-set') }));
    });
    container.querySelectorAll('[data-pal]').forEach((b) => {
      b.addEventListener('click', () => HF.Store.updateSettings({ accentPreset: b.getAttribute('data-pal') }));
    });
    container.querySelector('#custom-accent-picker').addEventListener('input', (e) => {
      HF.Store.updateSettings({ accentPreset: 'custom', customAccent: e.target.value });
    });
  }

  // ── 4. CUSTOM CATEGORIES ─────────────────────────────────────────────
  function renderCategories(container, state) {
    const cats = state.categories || HF.Schema.createDefaultCategories();
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Categories') +
        '<section class="card" style="display:flex;flex-direction:column;gap:12px">' +
          '<div class="setting-title">Add New Category</div>' +
          '<div style="display:flex;gap:8px;align-items:center">' +
            '<input type="color" id="new-cat-color" value="' + esc(viewState.newCatColor) + '" style="width:40px;height:40px;border:1px solid var(--border);border-radius:10px;background:var(--bg-subtle);padding:2px;cursor:pointer;flex-shrink:0">' +
            '<input id="new-cat-name" class="form-input" type="text" placeholder="e.g., Finance, Family, Study...">' +
            '<button type="button" class="btn btn-primary btn-sm" id="add-cat-btn">Add</button>' +
          '</div>' +
        '</section>' +

        '<div style="display:flex;flex-direction:column;gap:8px">' +
          cats.map((c) => {
            const count = state.habits.filter((h) => h.category === c.name).length + state.tasks.filter((t) => t.category === c.name).length;
            return (
              '<div class="cat-manage-row">' +
                '<input type="color" class="cat-edit-color" data-cid="' + esc(c.id) + '" value="' + esc(c.color) + '" style="width:30px;height:30px;border:0;background:none;padding:0;cursor:pointer;flex-shrink:0">' +
                '<input type="text" class="inline-input cat-edit-name" data-cid="' + esc(c.id) + '" value="' + esc(c.name) + '" style="flex:1;font-weight:600">' +
                '<span class="pill">' + count + '</span>' +
                '<button type="button" class="btn-icon sm" data-cat-del="' + esc(c.id) + '" title="Delete category">' + HF.icon('trash', 15) + '</button>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    const addCat = () => {
      const name = container.querySelector('#new-cat-name').value.trim();
      const color = container.querySelector('#new-cat-color').value;
      viewState.newCatColor = color;
      const res = HF.Store.addCategory({ name, color });
      if (res.ok) HF.UI.toast('Category added!', 'success');
      else HF.UI.toast(res.error, 'warning');
    };
    container.querySelector('#add-cat-btn').addEventListener('click', addCat);
    container.querySelector('#new-cat-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') addCat(); });

    container.querySelectorAll('.cat-edit-color').forEach((inp) => {
      inp.addEventListener('change', () => {
        HF.Store.updateCategory(inp.getAttribute('data-cid'), { color: inp.value });
      });
    });
    container.querySelectorAll('.cat-edit-name').forEach((inp) => {
      inp.addEventListener('change', () => {
        const res = HF.Store.updateCategory(inp.getAttribute('data-cid'), { name: inp.value });
        if (!res.ok) { HF.UI.toast(res.error, 'warning'); render(container, HF.Store.getState()); }
        else HF.UI.toast('Category updated.', 'success');
      });
    });
    container.querySelectorAll('[data-cat-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cat-del');
        HF.UI.confirmDialog('Delete Category', 'Items in this category will move to your first category.', 'Delete', () => {
          const res = HF.Store.deleteCategory(id);
          if (!res.ok) HF.UI.toast(res.error, 'warning');
          else HF.UI.toast('Category deleted.', 'info');
        }, true);
      });
    });
  }

  // ── 5. REARRANGE HABITS & TASKS ──────────────────────────────────────
  function renderRearrange(container, state) {
    const isHabits = viewState.rearrangeTab === 'habits';
    const items = isHabits
      ? state.habits.filter((h) => !h.archived).slice().sort((a, b) => (a.order || 0) - (b.order || 0))
      : state.tasks.filter((t) => !t.completed).slice().sort((a, b) => (a.order || 0) - (b.order || 0));

    const moveItem = (fromIdx, toIdx) => {
      if (toIdx < 0 || toIdx >= items.length || fromIdx === toIdx) return;
      const ids = items.map((x) => x.id);
      const [moved] = ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, moved);
      if (isHabits) HF.Store.reorderHabits(ids);
      else HF.Store.reorderTasks(ids);
    };

    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Rearrange') +
        '<div class="segmented" style="width:fit-content">' +
          '<button type="button" class="seg-btn' + (isHabits ? ' active' : '') + '" data-rtab="habits">Habits (' + state.habits.filter((h) => !h.archived).length + ')</button>' +
          '<button type="button" class="seg-btn' + (!isHabits ? ' active' : '') + '" data-rtab="tasks">Tasks (' + state.tasks.filter((t) => !t.completed).length + ')</button>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:8px" id="rearrange-list">' +
          (items.length
            ? items.map((it, idx) =>
                '<div class="rearrange-row" draggable="true" data-idx="' + idx + '">' +
                  '<span class="drag-handle">' + HF.icon('grip', 18) + '</span>' +
                  '<span style="font-size:18px">' + (isHabits ? esc(it.icon) : '•') + '</span>' +
                  '<span class="rearrange-title">' + esc(isHabits ? it.name : it.title) + '</span>' +
                  '<div class="rearrange-btns">' +
                    '<button type="button" class="btn-icon sm" data-move-up="' + idx + '"' + (idx === 0 ? ' disabled' : '') + ' aria-label="Move up">' + HF.icon('arrowUp', 16) + '</button>' +
                    '<button type="button" class="btn-icon sm" data-move-down="' + idx + '"' + (idx === items.length - 1 ? ' disabled' : '') + ' aria-label="Move down">' + HF.icon('arrowDown', 16) + '</button>' +
                  '</div>' +
                '</div>'
              ).join('')
            : '<div class="empty-state"><div class="empty-state-title">Nothing to reorder yet</div></div>') +
        '</div>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelectorAll('[data-rtab]').forEach((b) => {
      b.addEventListener('click', () => { viewState.rearrangeTab = b.getAttribute('data-rtab'); render(container, HF.Store.getState()); });
    });
    container.querySelectorAll('[data-move-up]').forEach((b) => {
      b.addEventListener('click', () => { const i = Number(b.getAttribute('data-move-up')); moveItem(i, i - 1); });
    });
    container.querySelectorAll('[data-move-down]').forEach((b) => {
      b.addEventListener('click', () => { const i = Number(b.getAttribute('data-move-down')); moveItem(i, i + 1); });
    });

    // HTML5 drag-and-drop support
    let dragIdx = -1;
    container.querySelectorAll('.rearrange-row').forEach((row) => {
      row.addEventListener('dragstart', () => {
        dragIdx = Number(row.getAttribute('data-idx'));
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const dropIdx = Number(row.getAttribute('data-idx'));
        if (dragIdx >= 0 && dropIdx >= 0) moveItem(dragIdx, dropIdx);
        dragIdx = -1;
      });
    });
  }

  // ── 6. GENERAL ───────────────────────────────────────────────────────
  function renderGeneral(container, state) {
    const s = state.settings;
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('General') +
        '<section class="card">' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Badges &amp; Celebrations</div><div class="setting-desc">Show milestones and confetti effects.</div></div>' +
            '<label class="switch' + (s.gamificationEnabled ? ' checked' : '') + '"><input type="checkbox" id="set-gamification"' + (s.gamificationEnabled ? ' checked' : '') + '><span class="switch-knob"></span></label>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Week Starts On</div></div>' +
            '<select id="set-weekstart" class="select-input">' +
              '<option value="1"' + (s.weekStartsOn === 1 ? ' selected' : '') + '>Monday</option>' +
              '<option value="0"' + (s.weekStartsOn === 0 ? ' selected' : '') + '>Sunday</option>' +
            '</select>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Streak Freezes</div><div class="setting-desc">Used total: ' + s.streakFreezesUsedTotal + '</div></div>' +
            '<div class="stepper">' +
              '<button type="button" class="stepper-btn" id="set-freeze-minus">-</button>' +
              '<span class="stepper-val">' + HF.icon('snowflake', 14) + ' ' + s.streakFreezesAvailable + '</span>' +
              '<button type="button" class="stepper-btn" id="set-freeze-plus">+</button>' +
            '</div>' +
          '</div>' +
          '<div class="setting-row" style="align-items:flex-start">' +
            '<div><div class="setting-title">Global Rest Days</div><div class="setting-desc">Days off never break streaks.</div></div>' +
            '<div class="day-pills">' +
              [1, 2, 3, 4, 5, 6, 0].map((d) =>
                '<button type="button" class="day-pill' + (s.globalRestDays.includes(d) ? ' selected' : '') + '" data-grest="' + d + '">' +
                  HF.DAYS_SHORT[d].slice(0, 2) +
                '</button>'
              ).join('') +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelector('#set-gamification').addEventListener('change', (e) => HF.Store.updateSettings({ gamificationEnabled: e.target.checked }));
    container.querySelector('#set-weekstart').addEventListener('change', (e) => HF.Store.updateSettings({ weekStartsOn: Number(e.target.value) === 0 ? 0 : 1 }));
    container.querySelector('#set-freeze-minus').addEventListener('click', () => HF.Store.updateSettings({ streakFreezesAvailable: Math.max(0, s.streakFreezesAvailable - 1) }));
    container.querySelector('#set-freeze-plus').addEventListener('click', () => HF.Store.updateSettings({ streakFreezesAvailable: Math.min(99, s.streakFreezesAvailable + 1) }));
    container.querySelectorAll('[data-grest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = Number(btn.getAttribute('data-grest'));
        const cur = s.globalRestDays.slice();
        const idx = cur.indexOf(d);
        if (idx >= 0) cur.splice(idx, 1); else cur.push(d);
        HF.Store.updateSettings({ globalRestDays: cur });
      });
    });
  }

  // ── 7. REMINDERS & AUDIO ─────────────────────────────────────────────
  function renderReminders(container, state) {
    const s = state.settings;
    const notif = HF.Reminders ? HF.Reminders.getStatus() : { isAndroid: false, permission: 'unsupported', exactAlarm: true, batteryOptimized: false, sdkInt: 0, scheduledCount: 0 };

    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Reminders & Audio', '<span class="pill pill-accent">' + notif.scheduledCount + ' scheduled</span>') +
        '<section class="card">' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Enable Reminders</div><div class="setting-desc">Alerts for habits &amp; tasks.</div></div>' +
            '<label class="switch' + (s.notificationsEnabled ? ' checked' : '') + '"><input type="checkbox" id="set-notif"' + (s.notificationsEnabled ? ' checked' : '') + '><span class="switch-knob"></span></label>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Notification Permission</div><div class="setting-desc">Status: <strong>' + esc(notif.permission) + '</strong></div></div>' +
            (notif.permission === 'granted'
              ? '<span class="pill pill-success">' + HF.icon('check', 12) + ' Allowed</span>'
              : '<button type="button" class="btn btn-primary btn-xs" id="set-notif-perm"' + (notif.permission === 'unsupported' ? ' disabled' : '') + '>Allow</button>') +
          '</div>' +
          (notif.isAndroid && notif.sdkInt >= 31
            ? '<div class="setting-row">' +
                '<div><div class="setting-title">Zero-Delay Exact Alarms</div></div>' +
                (notif.exactAlarm
                  ? '<span class="pill pill-success">' + HF.icon('check', 12) + ' Active</span>'
                  : '<button type="button" class="btn btn-secondary btn-xs" id="set-exact-alarm">Enable</button>') +
              '</div>'
            : '') +
          (notif.isAndroid && notif.batteryOptimized
            ? '<div class="setting-row">' +
                '<div><div class="setting-title">Battery Optimization</div><div class="setting-desc">Set Unrestricted for reliable alerts.</div></div>' +
                '<button type="button" class="btn btn-secondary btn-xs" id="set-battery-opt">Unrestrict</button>' +
              '</div>'
            : '') +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Test Notification</div></div>' +
            '<div style="display:flex;gap:6px">' +
              '<button type="button" class="btn btn-secondary btn-xs" id="set-test-now">Now</button>' +
              '<button type="button" class="btn btn-secondary btn-xs" id="set-test-5s">In 5s</button>' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Timer Chime</div></div>' +
            '<label class="switch' + (s.soundEnabled ? ' checked' : '') + '"><input type="checkbox" id="set-sound"' + (s.soundEnabled ? ' checked' : '') + '><span class="switch-knob"></span></label>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelector('#set-notif').addEventListener('change', (e) => HF.Store.updateSettings({ notificationsEnabled: e.target.checked }));
    container.querySelector('#set-sound').addEventListener('change', (e) => HF.Store.updateSettings({ soundEnabled: e.target.checked }));
    const permBtn = container.querySelector('#set-notif-perm');
    if (permBtn) permBtn.addEventListener('click', () => HF.Reminders.requestPermission().then((r) => { HF.UI.toast('Permission: ' + r, r === 'granted' ? 'success' : 'info'); render(container, HF.Store.getState()); }));
    const exactBtn = container.querySelector('#set-exact-alarm');
    if (exactBtn) exactBtn.addEventListener('click', () => HF.Reminders.requestExactAlarm());
    const batBtn = container.querySelector('#set-battery-opt');
    if (batBtn) batBtn.addEventListener('click', () => HF.Reminders.openBatterySettings());
    container.querySelector('#set-test-now').addEventListener('click', () => HF.Reminders.sendTest(0));
    container.querySelector('#set-test-5s').addEventListener('click', () => HF.Reminders.sendTest(5));
  }

  // ── 8. ARCHIVE ───────────────────────────────────────────────────────
  function renderArchive(container, state) {
    const archived = state.habits.filter((h) => h.archived);
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Archive') +
        (archived.length
          ? '<div style="display:flex;flex-direction:column;gap:10px">' +
              archived.map((h) =>
                '<div class="rearrange-row">' +
                  '<span style="font-size:20px">' + esc(h.icon) + '</span>' +
                  '<div style="flex:1;min-width:0"><div style="font-weight:700">' + esc(h.name) + '</div><div style="font-size:12.5px;color:var(--text-muted)">' + esc(h.category) + '</div></div>' +
                  '<button type="button" class="btn btn-secondary btn-xs" data-arc-restore="' + esc(h.id) + '">Restore</button>' +
                  '<button type="button" class="btn-icon sm" data-arc-del="' + esc(h.id) + '">' + HF.icon('trash', 15) + '</button>' +
                '</div>'
              ).join('') +
            '</div>'
          : '<div class="empty-state"><div class="empty-state-icon">📦</div><div class="empty-state-title">Archive is empty</div></div>') +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelectorAll('[data-arc-restore]').forEach((b) => {
      b.addEventListener('click', () => { HF.Store.toggleArchiveHabit(b.getAttribute('data-arc-restore')); HF.UI.toast('Habit restored!', 'success'); });
    });
    container.querySelectorAll('[data-arc-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-arc-del');
        HF.UI.confirmDialog('Delete Habit', 'Permanently delete this habit and its logs?', 'Delete', () => HF.Store.deleteHabit(id), true);
      });
    });
  }

  // ── 9. DATA & BACKUP (Hidden inside sub-page) ────────────────────────
  function renderData(container, state) {
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Data & Backup') +
        '<section class="card">' +
          '<div style="font-size:13px;color:var(--text-muted);margin-bottom:12px">' +
            state.habits.length + ' habits · ' + Object.keys(state.logs).length + ' days logged · ' + state.tasks.length + ' tasks' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">JSON Full Backup</div></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-exp-json">' + HF.icon('download', 14) + ' Export</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-imp-json-btn">' + HF.icon('upload', 14) + ' Import</button>' +
              '<input type="file" id="set-imp-json-file" accept=".json,application/json" style="display:none">' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">CSV Habit Logs</div></div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-exp-csv">' + HF.icon('download', 14) + ' Export</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-imp-csv-btn">' + HF.icon('upload', 14) + ' Import</button>' +
              '<input type="file" id="set-imp-csv-file" accept=".csv,text/csv" style="display:none">' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Sample Data (140 Days)</div><div class="setting-desc">Load demo habits &amp; logs to explore charts.</div></div>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="set-reset-sample">Load Sample</button>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div><div class="setting-title">Clear All Data</div><div class="setting-desc">Remove all habits, logs &amp; tasks.</div></div>' +
            '<button type="button" class="btn btn-danger btn-sm" id="set-clear-all">Clear All</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelector('#set-exp-json').addEventListener('click', () => HF.UI.toast('Exported ' + HF.Store.exportJSON(), 'success'));
    container.querySelector('#set-exp-csv').addEventListener('click', () => HF.UI.toast('Exported ' + HF.Store.exportCSV(), 'success'));

    const ji = container.querySelector('#set-imp-json-file');
    container.querySelector('#set-imp-json-btn').addEventListener('click', () => ji.click());
    ji.addEventListener('change', () => {
      const f = ji.files && ji.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { try { const x = HF.Store.importJSON(String(r.result)); HF.UI.toast('Imported ' + x.habits + ' habits & ' + x.tasks + ' tasks.', 'success'); } catch (e) { HF.UI.toast(e.message, 'error'); } };
      r.readAsText(f); ji.value = '';
    });

    const ci = container.querySelector('#set-imp-csv-file');
    container.querySelector('#set-imp-csv-btn').addEventListener('click', () => ci.click());
    ci.addEventListener('change', () => {
      const f = ci.files && ci.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { try { const x = HF.Store.importCSV(String(r.result)); HF.UI.toast('Imported ' + x.importedLogs + ' log entries.', 'success'); } catch (e) { HF.UI.toast(e.message, 'error'); } };
      r.readAsText(f); ci.value = '';
    });

    container.querySelector('#set-reset-sample').addEventListener('click', () => {
      HF.UI.confirmDialog('Load Sample Data', 'Replace current habits, logs & tasks with the 140-day demo dataset?', 'Load Sample', () => {
        HF.Store.resetToSampleData();
        HF.UI.toast('Sample data loaded!', 'success');
      }, false);
    });

    container.querySelector('#set-clear-all').addEventListener('click', () => {
      HF.UI.confirmDialog('Clear All Data', 'Delete all habits, logs & tasks from this device?', 'Clear All', () => {
        HF.Store.clearAllData();
        HF.UI.toast('Workspace cleared.', 'info');
      }, true);
    });
  }

  // ── 10. LEARN HOW TO USE ─────────────────────────────────────────────
  function renderHowTo(container) {
    const steps = [
      { n: '1', t: 'Create Habits & Tasks', d: 'Tap + Add anytime to create daily habits (Yes/No, Count, Timer, or Quit) and to-do tasks with reminders.' },
      { n: '2', t: 'Check In Each Day', d: 'Open Today to check off habits, log water/pages, run Focus/Pomodoro timers, or add quick reflections.' },
      { n: '3', t: 'Customize Your Setup', d: 'In Settings, create your own Categories, pick a Color Combination, and Rearrange the exact order of items.' },
      { n: '4', t: 'Track Your Rhythm', d: 'Visit Analytics for streaks, your Activity Heatmap, best days, and an interactive calendar to edit past check-ins.' },
      { n: '5', t: 'Back Up & Stay Alert', d: 'Enable Exact Alarms in Reminders & Audio for zero-delay notifications, and connect Firebase for online auto-backup.' },
    ];
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('Learn How to Use') +
        steps.map((st) =>
          '<div class="guide-step-card">' +
            '<div class="guide-step-num">' + st.n + '</div>' +
            '<div><div style="font-size:15.5px;font-weight:700">' + esc(st.t) + '</div><div style="font-size:13.5px;color:var(--text-muted);margin-top:3px">' + esc(st.d) + '</div></div>' +
          '</div>'
        ).join('') +
      '</div>';
    container.querySelector('#set-back-btn').addEventListener('click', goBack);
  }

  // ── 11. ABOUT ────────────────────────────────────────────────────────
  function renderAbout(container) {
    const ver = HF.AppUpdater ? HF.AppUpdater.getCurrentVersion() : { name: '3.1.0', code: 6 };
    container.innerHTML =
      '<div class="page-container">' +
        renderSubpageHeader('About') +
        '<section class="card" style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:26px 18px">' +
          '<img src="assets/chhondo-logo.png" alt="Chhondo ছন্দ logo" style="width:110px;height:110px;object-fit:contain">' +
          '<div style="font-size:22px;font-weight:800">Chhondo · ছন্দ</div>' +
          '<span class="pill pill-accent">Version ' + esc(ver.name) + '</span>' +
          '<p style="font-size:14px;color:var(--text-muted);max-width:340px">A calm, simple habit tracker and daily task manager designed to help you build lasting consistency.</p>' +
          '<button type="button" class="btn btn-primary btn-sm" id="about-check-update" style="margin-top:6px">' + HF.icon('downloadCloud', 15) + ' Check for Updates</button>' +
        '</section>' +
        '<section class="card">' +
          '<div class="setting-title" style="margin-bottom:6px">Developer Info</div>' +
          '<div style="font-size:13.5px;color:var(--text-muted)">Developer details will be added here in a future release.</div>' +
        '</section>' +
      '</div>';
    container.querySelector('#set-back-btn').addEventListener('click', goBack);
    container.querySelector('#about-check-update').addEventListener('click', () => {
      if (HF.AppUpdater) HF.AppUpdater.checkForUpdate(false);
    });
  }

  function render(container, state) {
    switch (viewState.subpage) {
      case 'profile': return renderProfile(container, state);
      case 'firebase': return renderFirebase(container, state);
      case 'admin': return renderAdmin(container);
      case 'theme': return renderTheme(container, state);
      case 'categories': return renderCategories(container, state);
      case 'rearrange': return renderRearrange(container, state);
      case 'general': return renderGeneral(container, state);
      case 'reminders': return renderReminders(container, state);
      case 'applock': return renderAppLock(container);
      case 'archive': return renderArchive(container, state);
      case 'data': return renderData(container, state);
      case 'howto': return renderHowTo(container);
      case 'about': return renderAbout(container);
      default: return renderMainMenu(container, state);
    }
  }

  HF.SettingsView = { render, openSubpage, goBack, isInSubpage };
})(window);
