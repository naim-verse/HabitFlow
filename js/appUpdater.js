/**
 * Chhondo (ছন্দ) — Over-the-Air In-App Updater
 * Checks Firestore `app_config/latest_release` for newer APK releases and
 * downloads + installs directly via Android's native PackageInstaller bridge.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  const FALLBACK_VERSION_CODE = 6;
  const FALLBACK_VERSION_NAME = '3.1.0';

  let activeRelease = null;

  function getCurrentVersion() {
    if (global.AndroidBridge && typeof global.AndroidBridge.getAppVersionCode === 'function') {
      try {
        return {
          code: Number(global.AndroidBridge.getAppVersionCode()) || FALLBACK_VERSION_CODE,
          name: String(global.AndroidBridge.getAppVersionName() || FALLBACK_VERSION_NAME),
        };
      } catch (_e) {}
    }
    return { code: FALLBACK_VERSION_CODE, name: FALLBACK_VERSION_NAME };
  }

  function readFsField(fields, key, fallback) {
    const f = fields && fields[key];
    if (!f) return fallback;
    if (f.stringValue !== undefined) return f.stringValue;
    if (f.integerValue !== undefined) return Number(f.integerValue);
    if (f.booleanValue !== undefined) return Boolean(f.booleanValue);
    return fallback;
  }

  async function fetchLatestRelease() {
    const projectId = (HF.FirebaseSync && HF.FirebaseSync.getStatus().projectId) ||
      (global.CHHONDO_FIREBASE_DEFAULT && global.CHHONDO_FIREBASE_DEFAULT.projectId) || '';
    if (!projectId) return null;

    const url = 'https://firestore.googleapis.com/v1/projects/' +
      encodeURIComponent(projectId) +
      '/databases/(default)/documents/app_config/latest_release';

    let res;
    if (HF.FirebaseSync && typeof HF.FirebaseSync.rawHttpGet === 'function') {
      res = await HF.FirebaseSync.rawHttpGet(url);
    } else {
      const fRes = await fetch(url);
      res = { status: fRes.status, body: await fRes.text() };
    }

    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) {
      throw new Error('Could not check updates (HTTP ' + res.status + ').');
    }
    const doc = JSON.parse(res.body || '{}');
    if (!doc.fields) return null;
    return {
      versionCode: Number(readFsField(doc.fields, 'versionCode', 0)) || 0,
      versionName: String(readFsField(doc.fields, 'versionName', '')),
      downloadUrl: String(readFsField(doc.fields, 'downloadUrl', '')).trim(),
      releaseNotes: String(readFsField(doc.fields, 'releaseNotes', '')).trim(),
      forceUpdate: Boolean(readFsField(doc.fields, 'forceUpdate', false)),
    };
  }

  function _onNativeProgress(pct, label) {
    const fill = document.getElementById('upd-prog-fill');
    const txt = document.getElementById('upd-prog-text');
    const wrap = document.getElementById('upd-prog-wrap');
    if (wrap) wrap.style.display = 'flex';
    if (fill) fill.style.width = Math.max(0, Math.min(100, Number(pct) || 0)) + '%';
    if (txt) txt.textContent = label || (pct + '%');
  }

  function _onNativeError(msg) {
    const btn = document.getElementById('upd-install-btn');
    const txt = document.getElementById('upd-prog-text');
    if (btn) { btn.disabled = false; btn.textContent = 'Retry Download'; }
    if (txt) txt.textContent = msg || 'Download failed.';
    if (HF.UI) HF.UI.toast(msg || 'Update download failed.', 'error');
  }

  function openUpdateModal(remote, local) {
    activeRelease = remote;
    const html =
      '<div class="modal-header">' +
        '<h3 class="modal-title">' + HF.icon('downloadCloud', 20) + ' Update Available</h3>' +
        (!remote.forceUpdate ? '<button type="button" class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' : '') +
      '</div>' +
      '<div class="modal-body" style="gap:12px">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<span class="pill">v' + esc(local.name) + '</span>' +
          '<span style="color:var(--text-faint)">→</span>' +
          '<span class="pill pill-success">v' + esc(remote.versionName || remote.versionCode) + '</span>' +
        '</div>' +
        (remote.releaseNotes
          ? '<div style="font-size:14px;color:var(--text-secondary);white-space:pre-line;background:var(--bg-subtle);padding:12px;border-radius:12px;border:1px solid var(--border)">' +
              esc(remote.releaseNotes) +
            '</div>'
          : '<p style="font-size:14px;color:var(--text-secondary)">A newer version of Chhondo · ছন্দ is ready to install.</p>') +
        '<div id="upd-prog-wrap" style="display:none;flex-direction:column;gap:6px">' +
          '<div class="update-progress-track"><div class="update-progress-fill" id="upd-prog-fill"></div></div>' +
          '<div id="upd-prog-text" style="font-size:12.5px;color:var(--text-muted);text-align:center">Preparing download...</div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-footer">' +
        (!remote.forceUpdate ? '<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Later</button>' : '') +
        '<button type="button" class="btn btn-primary btn-sm" id="upd-install-btn">' + HF.icon('download', 15) + ' Download &amp; Install</button>' +
      '</div>';

    const root = HF.UI.openModal(html, { size: 'narrow' });
    const installBtn = root.querySelector('#upd-install-btn');
    installBtn.addEventListener('click', () => {
      if (!remote.downloadUrl) {
        HF.UI.toast('Update URL is missing.', 'error');
        return;
      }

      if (global.AndroidBridge && typeof global.AndroidBridge.downloadAndInstallApk === 'function') {
        if (typeof global.AndroidBridge.canInstallPackages === 'function' && !global.AndroidBridge.canInstallPackages()) {
          HF.UI.toast('Allow "Install unknown apps" for Chhondo, then tap Update again.', 'warning', { duration: 6000 });
          global.AndroidBridge.openInstallPermissionSettings();
          return;
        }
        installBtn.disabled = true;
        installBtn.textContent = 'Downloading...';
        _onNativeProgress(2, 'Connecting...');
        global.AndroidBridge.downloadAndInstallApk(remote.downloadUrl);
      } else {
        window.open(remote.downloadUrl, '_blank', 'noopener');
      }
    });
  }

  async function checkForUpdate(silent) {
    try {
      const local = getCurrentVersion();
      const remote = await fetchLatestRelease();
      if (!remote || !remote.versionCode) {
        if (!silent && HF.UI) HF.UI.toast('You\'re on the latest version (v' + local.name + ')!', 'success');
        return { updateAvailable: false };
      }
      if (remote.versionCode > local.code) {
        // Wait if App Lock is currently showing
        const showWhenReady = () => {
          if (HF.AppLock && HF.AppLock.isLocked()) {
            setTimeout(showWhenReady, 800);
          } else {
            openUpdateModal(remote, local);
          }
        };
        showWhenReady();
        return { updateAvailable: true, remote, local };
      }
      if (!silent && HF.UI) HF.UI.toast('You\'re up to date (v' + local.name + ')!', 'success');
      return { updateAvailable: false, remote, local };
    } catch (err) {
      if (!silent && HF.UI) HF.UI.toast(err.message || 'Could not check for updates.', 'warning');
      return { updateAvailable: false, error: err.message };
    }
  }

  HF.AppUpdater = {
    getCurrentVersion,
    fetchLatestRelease,
    checkForUpdate,
    openUpdateModal,
    _onNativeProgress,
    _onNativeError,
  };
})(window);
