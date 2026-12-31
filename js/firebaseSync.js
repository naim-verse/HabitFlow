/**
 * Chhondo (ছন্দ) — Firebase Auth + Cloud Firestore Sync + Admin Push Broadcasts
 *
 * Zero-SDK, pure REST implementation (works reliably on file://, Android WebView, & Web):
 *   - Firebase Auth REST (Email/Password Sign-Up, Sign-In, Password Reset, Token Refresh)
 *   - Cloud Firestore REST (`users/{uid}`) for automatic online backup & restore
 *   - Admin Push Broadcasts (`push_messages` collection) — send notifications to ALL users
 *     or a specific user, delivered in real time when open and via native Android AlarmManager
 *     background polling (`FirebasePushPoller.java`) even when the app is closed!
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const FB_KEY = 'chhondo_firebase_v1';

  const defaults = global.CHHONDO_FIREBASE_DEFAULT || {};

  let config = {
    apiKey: String(defaults.apiKey || '').trim(),
    projectId: String(defaults.projectId || '').trim(),
    adminEmail: String(defaults.adminEmail || '').trim().toLowerCase(),
    idToken: '',
    refreshToken: '',
    expiresAt: 0,
    uid: '',
    email: '',
    displayName: '',
    autoSync: true,
    lastSyncedAt: '',
    lastSeenPushAt: 0,
    lastError: '',
  };

  let runtimeStatus = 'disconnected'; // 'disconnected' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error'
  let autoSyncTimer = null;
  let pushTimer = null;
  let httpSeq = 0;
  const httpCallbacks = new Map();
  const listeners = new Set();

  function hasNativeHttp() {
    return Boolean(global.AndroidBridge && typeof global.AndroidBridge.httpRequest === 'function');
  }

  function isAndroidApp() {
    return Boolean(global.AndroidBridge && typeof global.AndroidBridge.isAndroidApp === 'function' && global.AndroidBridge.isAndroidApp());
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(FB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        config = Object.assign({}, config, parsed);
      }
    } catch (_e) {}

    // Allow baked defaults to fill blank fields
    if (!config.apiKey && defaults.apiKey) config.apiKey = String(defaults.apiKey).trim();
    if (!config.projectId && defaults.projectId) config.projectId = String(defaults.projectId).trim();
    if (!config.adminEmail && defaults.adminEmail) config.adminEmail = String(defaults.adminEmail).trim().toLowerCase();

    if (isSignedIn()) {
      runtimeStatus = navigator.onLine === false ? 'offline' : (config.lastError ? 'error' : 'synced');
    } else {
      runtimeStatus = 'disconnected';
    }
  }

  function saveConfigInternal() {
    try {
      localStorage.setItem(FB_KEY, JSON.stringify(config));
    } catch (_e) {}
    syncNativePollerConfig();
  }

  function syncNativePollerConfig() {
    if (!global.AndroidBridge || typeof global.AndroidBridge.configureFirebasePush !== 'function') return;
    try {
      global.AndroidBridge.configureFirebasePush(JSON.stringify({
        apiKey: config.apiKey,
        projectId: config.projectId,
        idToken: config.idToken,
        refreshToken: config.refreshToken,
        uid: config.uid,
        email: config.email,
        lastSeenMs: config.lastSeenPushAt || 0,
      }));
    } catch (_e) {}
  }

  function isConfigured() {
    return Boolean(config.apiKey && config.projectId);
  }

  function isSignedIn() {
    return Boolean(isConfigured() && config.uid && (config.idToken || config.refreshToken));
  }

  function isAdmin() {
    if (!isSignedIn() || !config.adminEmail) return false;
    return config.email.toLowerCase() === config.adminEmail.toLowerCase();
  }

  function emit() {
    const snap = getStatus();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (err) {
        console.error('FirebaseSync listener error:', err);
      }
    });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  function getStatus() {
    return {
      status: runtimeStatus,
      configured: isConfigured(),
      signedIn: isSignedIn(),
      isAdmin: isAdmin(),
      isAndroid: isAndroidApp(),
      apiKey: config.apiKey,
      projectId: config.projectId,
      adminEmail: config.adminEmail,
      uid: config.uid,
      email: config.email,
      displayName: config.displayName,
      autoSync: Boolean(config.autoSync),
      lastSyncedAt: config.lastSyncedAt,
      lastError: config.lastError,
    };
  }

  function parseFirebaseSnippet(text) {
    const s = String(text || '');
    const out = {};
    const apiMatch = s.match(/["']?apiKey["']?\s*[:=]\s*["']([^"']+)["']/);
    const projMatch = s.match(/["']?projectId["']?\s*[:=]\s*["']([^"']+)["']/);
    if (apiMatch) out.apiKey = apiMatch[1].trim();
    if (projMatch) out.projectId = projMatch[1].trim();
    return out;
  }

  function saveProjectConfig(patch) {
    if (patch.apiKey !== undefined) config.apiKey = String(patch.apiKey || '').trim();
    if (patch.projectId !== undefined) config.projectId = String(patch.projectId || '').trim();
    if (patch.adminEmail !== undefined) config.adminEmail = String(patch.adminEmail || '').trim().toLowerCase();
    if (typeof patch.autoSync === 'boolean') config.autoSync = patch.autoSync;
    config.lastError = '';
    saveConfigInternal();
    emit();
  }

  // ── Unified HTTP Transport ───────────────────────────────────────────
  function httpRequest(method, url, headers, body) {
    if (hasNativeHttp()) {
      return new Promise((resolve, reject) => {
        const reqId = 'fb_' + (++httpSeq) + '_' + Date.now();
        const timer = setTimeout(() => {
          if (httpCallbacks.has(reqId)) {
            httpCallbacks.delete(reqId);
            reject(new Error('Request timed out.'));
          }
        }, 30000);
        httpCallbacks.set(reqId, (res) => {
          clearTimeout(timer);
          if (res.error) reject(new Error(res.error));
          else resolve(res);
        });
        try {
          global.AndroidBridge.httpRequest(
            reqId,
            method,
            url,
            JSON.stringify(headers || {}),
            body !== undefined && body !== null ? String(body) : ''
          );
        } catch (err) {
          clearTimeout(timer);
          httpCallbacks.delete(reqId);
          reject(err);
        }
      });
    }

    return fetch(url, {
      method,
      headers: headers || {},
      body: method === 'GET' || method === 'HEAD' ? undefined : body,
    }).then(async (res) => ({
      status: res.status,
      body: await res.text(),
    }));
  }

  function _onNativeHttpResponse(reqId, payloadJson) {
    const cb = httpCallbacks.get(reqId);
    if (!cb) return;
    httpCallbacks.delete(reqId);
    try {
      cb(typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson);
    } catch (err) {
      cb({ status: 0, body: '', error: err.message });
    }
  }

  // ── Firestore Value Helpers ──────────────────────────────────────────
  function fsStr(v) { return { stringValue: String(v === null || v === undefined ? '' : v) }; }
  function fsInt(v) { return { integerValue: String(Math.round(Number(v) || 0)) }; }

  function readFsField(fields, key, fallback) {
    const f = fields && fields[key];
    if (!f) return fallback;
    if (f.stringValue !== undefined) return f.stringValue;
    if (f.integerValue !== undefined) return Number(f.integerValue);
    if (f.doubleValue !== undefined) return Number(f.doubleValue);
    if (f.booleanValue !== undefined) return Boolean(f.booleanValue);
    return fallback;
  }

  function friendlyAuthError(rawMsg) {
    const m = String(rawMsg || '');
    if (m.includes('EMAIL_EXISTS')) return 'This email is already registered.';
    if (m.includes('INVALID_LOGIN_CREDENTIALS') || m.includes('INVALID_PASSWORD') || m.includes('EMAIL_NOT_FOUND')) {
      return 'Incorrect email or password.';
    }
    if (m.includes('WEAK_PASSWORD')) return 'Password must be at least 6 characters.';
    if (m.includes('INVALID_EMAIL')) return 'Please enter a valid email address.';
    if (m.includes('TOO_MANY_ATTEMPTS')) return 'Too many attempts. Try again shortly.';
    if (m.includes('API_KEY_INVALID') || m.includes('API key not valid')) return 'Invalid Firebase API Key.';
    return m || 'Authentication failed.';
  }

  // ── Firebase Auth REST ───────────────────────────────────────────────
  function applyAuthSession(data, fallbackName) {
    config.idToken = data.idToken || '';
    if (data.refreshToken) config.refreshToken = data.refreshToken;
    config.expiresAt = Date.now() + (Number(data.expiresIn) || 3500) * 1000;
    config.uid = data.localId || config.uid;
    config.email = (data.email || config.email || '').toLowerCase();
    config.displayName = data.displayName || fallbackName || config.displayName || '';
    config.lastError = '';
    if (!config.lastSeenPushAt) config.lastSeenPushAt = Date.now() - 60000;
    runtimeStatus = 'synced';
    saveConfigInternal();

    // Fill empty local profile info
    const curProf = HF.Store.getState().profile || {};
    const patch = {};
    if (!curProf.email && config.email) patch.email = config.email;
    if (!curProf.name && config.displayName) patch.name = config.displayName;
    if (Object.keys(patch).length > 0) HF.Store.updateProfile(patch);

    emit();
  }

  async function ensureValidToken() {
    if (!isConfigured()) throw new Error('Firebase project is not configured.');
    if (!config.idToken && !config.refreshToken) throw new Error('Please sign in first.');
    if (config.idToken && config.expiresAt && Date.now() < config.expiresAt - 60000) {
      return config.idToken;
    }
    if (!config.refreshToken) throw new Error('Session expired. Please sign in again.');

    const res = await httpRequest(
      'POST',
      'https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(config.apiKey),
      { 'Content-Type': 'application/x-www-form-urlencoded' },
      'grant_type=refresh_token&refresh_token=' + encodeURIComponent(config.refreshToken)
    );
    const data = JSON.parse(res.body || '{}');
    if (res.status < 200 || res.status >= 300 || !data.id_token) {
      throw new Error('Session expired. Please sign in again.');
    }
    config.idToken = data.id_token;
    if (data.refresh_token) config.refreshToken = data.refresh_token;
    config.expiresAt = Date.now() + (Number(data.expires_in) || 3500) * 1000;
    saveConfigInternal();
    return config.idToken;
  }

  async function signUp(email, password, displayName) {
    if (!isConfigured()) throw new Error('Save your Firebase API Key & Project ID first.');
    const res = await httpRequest(
      'POST',
      'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + encodeURIComponent(config.apiKey),
      { 'Content-Type': 'application/json' },
      JSON.stringify({ email: email.trim(), password, returnSecureToken: true })
    );
    const data = JSON.parse(res.body || '{}');
    if (res.status < 200 || res.status >= 300) {
      throw new Error(friendlyAuthError(data.error && data.error.message));
    }
    applyAuthSession(data, displayName);
    await backupNow(true);
    checkIncomingPushes();
    return getStatus();
  }

  async function signIn(email, password) {
    if (!isConfigured()) throw new Error('Save your Firebase API Key & Project ID first.');
    const res = await httpRequest(
      'POST',
      'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(config.apiKey),
      { 'Content-Type': 'application/json' },
      JSON.stringify({ email: email.trim(), password, returnSecureToken: true })
    );
    const data = JSON.parse(res.body || '{}');
    if (res.status < 200 || res.status >= 300) {
      throw new Error(friendlyAuthError(data.error && data.error.message));
    }
    applyAuthSession(data);
    checkIncomingPushes();
    return getStatus();
  }

  async function sendPasswordReset(email) {
    if (!isConfigured()) throw new Error('Save your Firebase API Key & Project ID first.');
    const res = await httpRequest(
      'POST',
      'https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=' + encodeURIComponent(config.apiKey),
      { 'Content-Type': 'application/json' },
      JSON.stringify({ requestType: 'PASSWORD_RESET', email: email.trim() })
    );
    const data = JSON.parse(res.body || '{}');
    if (res.status < 200 || res.status >= 300) {
      throw new Error(friendlyAuthError(data.error && data.error.message));
    }
    return true;
  }

  function signOut() {
    if (autoSyncTimer) clearTimeout(autoSyncTimer);
    config.idToken = '';
    config.refreshToken = '';
    config.expiresAt = 0;
    config.uid = '';
    config.email = '';
    config.displayName = '';
    config.lastError = '';
    runtimeStatus = 'disconnected';
    saveConfigInternal();
    emit();
  }

  // ── Cloud Firestore Sync (`users/{uid}`) ─────────────────────────────
  function firestoreBase() {
    return 'https://firestore.googleapis.com/v1/projects/' +
      encodeURIComponent(config.projectId) +
      '/databases/(default)/documents';
  }

  async function backupNow(silent) {
    if (!isSignedIn()) {
      if (!silent && HF.UI) HF.UI.toast('Sign in to Firebase first.', 'warning');
      return { ok: false, error: 'Not signed in' };
    }
    if (navigator.onLine === false) {
      runtimeStatus = 'offline';
      emit();
      if (!silent && HF.UI) HF.UI.toast('Offline — sync will retry when online.', 'warning');
      return { ok: false, error: 'Offline' };
    }

    runtimeStatus = 'syncing';
    config.lastError = '';
    emit();

    try {
      const token = await ensureValidToken();
      const state = HF.Store.getState();
      const stateJson = JSON.stringify({
        app: 'Chhondo',
        schemaVersion: HF.Schema.SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        profile: state.profile,
        categories: state.categories,
        habits: state.habits,
        logs: state.logs,
        tasks: state.tasks,
        settings: state.settings,
      });

      const docUrl = firestoreBase() + '/users/' + encodeURIComponent(config.uid);
      const body = JSON.stringify({
        fields: {
          uid: fsStr(config.uid),
          email: fsStr(config.email),
          displayName: fsStr(state.profile?.name || config.displayName || config.email.split('@')[0]),
          habitsCount: fsInt(state.habits.filter((h) => !h.archived).length),
          tasksCount: fsInt(state.tasks.filter((t) => !t.completed).length),
          appVersion: fsStr('3.1.0'),
          updatedAt: fsInt(Date.now()),
          stateJson: fsStr(stateJson),
        },
      });

      const res = await httpRequest(
        'PATCH',
        docUrl,
        { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body
      );

      if (res.status < 200 || res.status >= 300) {
        let msg = 'Firestore backup failed (HTTP ' + res.status + ').';
        try {
          const e = JSON.parse(res.body || '{}');
          if (e.error && e.error.message) msg = e.error.message;
        } catch (_e) {}
        throw new Error(msg);
      }

      config.lastSyncedAt = new Date().toISOString();
      config.lastError = '';
      runtimeStatus = 'synced';
      saveConfigInternal();
      emit();

      if (!silent && HF.UI) HF.UI.toast('Synced to Firebase!', 'success');
      return { ok: true };
    } catch (err) {
      config.lastError = err.message || 'Sync error';
      runtimeStatus = 'error';
      saveConfigInternal();
      emit();
      if (!silent && HF.UI) HF.UI.toast('Sync failed: ' + config.lastError, 'error');
      return { ok: false, error: config.lastError };
    }
  }

  async function restoreFromCloud() {
    if (!isSignedIn()) throw new Error('Sign in to Firebase first.');
    runtimeStatus = 'syncing';
    config.lastError = '';
    emit();

    try {
      const token = await ensureValidToken();
      const docUrl = firestoreBase() + '/users/' + encodeURIComponent(config.uid);
      const res = await httpRequest('GET', docUrl, { Authorization: 'Bearer ' + token });
      if (res.status === 404) {
        runtimeStatus = 'synced';
        emit();
        throw new Error('No cloud backup found yet for this account.');
      }
      if (res.status < 200 || res.status >= 300) {
        throw new Error('Could not fetch backup (HTTP ' + res.status + ').');
      }
      const doc = JSON.parse(res.body || '{}');
      const stateJson = readFsField(doc.fields, 'stateJson', '');
      if (!stateJson) throw new Error('Backup document is empty.');
      const parsed = JSON.parse(stateJson);
      const summary = HF.Store.applyRemoteState(parsed);
      config.lastSyncedAt = new Date().toISOString();
      config.lastError = '';
      runtimeStatus = 'synced';
      saveConfigInternal();
      emit();
      return summary;
    } catch (err) {
      config.lastError = err.message || 'Restore failed';
      runtimeStatus = 'error';
      saveConfigInternal();
      emit();
      throw err;
    }
  }

  function scheduleAutoSync() {
    if (!isSignedIn() || !config.autoSync) return;
    if (autoSyncTimer) clearTimeout(autoSyncTimer);
    if (navigator.onLine === false) {
      runtimeStatus = 'offline';
      emit();
      return;
    }
    runtimeStatus = 'pending';
    emit();
    autoSyncTimer = setTimeout(() => {
      backupNow(true);
    }, 4000);
  }

  // ── Admin Broadcasts & Incoming Push Poller ──────────────────────────
  async function fetchAllUsers() {
    const token = await ensureValidToken();
    const res = await httpRequest(
      'GET',
      firestoreBase() + '/users?pageSize=100',
      { Authorization: 'Bearer ' + token }
    );
    if (res.status < 200 || res.status >= 300) {
      throw new Error('Cannot load users (HTTP ' + res.status + '). Check Admin email in Firestore rules.');
    }
    const data = JSON.parse(res.body || '{}');
    const docs = Array.isArray(data.documents) ? data.documents : [];
    return docs.map((d) => ({
      uid: readFsField(d.fields, 'uid', ''),
      email: readFsField(d.fields, 'email', ''),
      displayName: readFsField(d.fields, 'displayName', ''),
      habitsCount: readFsField(d.fields, 'habitsCount', 0),
      updatedAt: readFsField(d.fields, 'updatedAt', 0),
    })).filter((u) => u.email || u.uid);
  }

  async function sendAdminPush(input) {
    const title = String(input.title || '').trim();
    const body = String(input.body || '').trim();
    const target = String(input.target || 'all').trim().toLowerCase() || 'all';
    if (!title || !body) throw new Error('Enter both title and message.');

    const token = await ensureValidToken();
    const res = await httpRequest(
      'POST',
      firestoreBase() + '/push_messages',
      { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      JSON.stringify({
        fields: {
          title: fsStr(title),
          body: fsStr(body),
          target: fsStr(target),
          sentBy: fsStr(config.email),
          createdAt: fsInt(Date.now()),
        },
      })
    );
    if (res.status < 200 || res.status >= 300) {
      let msg = 'Send failed (HTTP ' + res.status + ').';
      try {
        const e = JSON.parse(res.body || '{}');
        if (e.error && e.error.message) msg = e.error.message;
      } catch (_e) {}
      throw new Error(msg);
    }
    return true;
  }

  async function fetchRecentPushes() {
    const token = await ensureValidToken();
    const res = await httpRequest(
      'GET',
      firestoreBase() + '/push_messages?pageSize=30',
      { Authorization: 'Bearer ' + token }
    );
    if (res.status < 200 || res.status >= 300) return [];
    const data = JSON.parse(res.body || '{}');
    const docs = Array.isArray(data.documents) ? data.documents : [];
    return docs.map((d) => ({
      title: readFsField(d.fields, 'title', ''),
      body: readFsField(d.fields, 'body', ''),
      target: readFsField(d.fields, 'target', 'all'),
      sentBy: readFsField(d.fields, 'sentBy', ''),
      createdAt: readFsField(d.fields, 'createdAt', 0),
    })).sort((a, b) => b.createdAt - a.createdAt);
  }

  async function checkIncomingPushes() {
    if (!isSignedIn() || navigator.onLine === false) return;
    try {
      const token = await ensureValidToken();
      const res = await httpRequest(
        'GET',
        firestoreBase() + '/push_messages?pageSize=20',
        { Authorization: 'Bearer ' + token }
      );
      if (res.status < 200 || res.status >= 300) return;
      const data = JSON.parse(res.body || '{}');
      const docs = Array.isArray(data.documents) ? data.documents : [];

      let maxSeen = Number(config.lastSeenPushAt) || 0;
      const myEmail = config.email.toLowerCase();
      const myUid = config.uid;

      docs.forEach((d) => {
        const createdAt = Number(readFsField(d.fields, 'createdAt', 0)) || 0;
        if (createdAt <= (Number(config.lastSeenPushAt) || 0)) return;
        const target = String(readFsField(d.fields, 'target', 'all')).toLowerCase();
        const matches = target === 'all' || target === myEmail || target === myUid;
        if (createdAt > maxSeen) maxSeen = createdAt;
        if (!matches) return;

        const title = readFsField(d.fields, 'title', 'Chhondo · ছন্দ');
        const body = readFsField(d.fields, 'body', '');

        if (global.AndroidBridge && typeof global.AndroidBridge.showPushNotification === 'function') {
          global.AndroidBridge.showPushNotification(title, body);
        } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try { new Notification(title, { body }); } catch (_e) {}
        }
        if (HF.UI && HF.UI.toast) {
          HF.UI.toast(title + (body ? ': ' + body : ''), 'info', { duration: 7000 });
        }
      });

      if (maxSeen > (Number(config.lastSeenPushAt) || 0)) {
        config.lastSeenPushAt = maxSeen;
        saveConfigInternal();
      }
    } catch (_e) {}
  }

  function rawHttpGet(url) {
    return httpRequest('GET', url, {});
  }

  async function publishAppRelease(input) {
    if (!isAdmin()) throw new Error('Admin sign-in required.');
    const versionCode = Math.max(1, parseInt(input.versionCode, 10) || 0);
    const versionName = String(input.versionName || '').trim();
    const downloadUrl = String(input.downloadUrl || '').trim();
    const releaseNotes = String(input.releaseNotes || '').trim();
    const forceUpdate = Boolean(input.forceUpdate);
    if (!versionName || !downloadUrl) {
      throw new Error('Version Name and Download URL are required.');
    }
    const token = await ensureValidToken();
    const url = firestoreBase() + '/app_config/latest_release';
    const res = await httpRequest(
      'PATCH',
      url,
      { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      JSON.stringify({
        fields: {
          versionCode: fsInt(versionCode),
          versionName: fsStr(versionName),
          downloadUrl: fsStr(downloadUrl),
          releaseNotes: fsStr(releaseNotes),
          forceUpdate: { booleanValue: forceUpdate },
          publishedBy: fsStr(config.email),
          publishedAt: fsInt(Date.now()),
        },
      })
    );
    if (res.status < 200 || res.status >= 300) {
      let msg = 'Publish failed (HTTP ' + res.status + ').';
      try {
        const e = JSON.parse(res.body || '{}');
        if (e.error && e.error.message) msg = e.error.message;
      } catch (_e) {}
      throw new Error(msg);
    }
    return true;
  }

  function getFirestoreRules(adminEmail) {
    const email = (adminEmail || config.adminEmail || 'YOUR_ADMIN_EMAIL@gmail.com').trim().toLowerCase();
    return [
      "rules_version = '2';",
      'service cloud.firestore {',
      '  match /databases/{database}/documents {',
      '    function isAdmin() {',
      '      return request.auth != null',
      "        && request.auth.token.email == '" + email + "';",
      '    }',
      '    match /users/{userId} {',
      '      allow read, write: if request.auth != null && (request.auth.uid == userId || isAdmin());',
      '    }',
      '    match /push_messages/{msgId} {',
      '      allow read: if request.auth != null;',
      '      allow create, update, delete: if isAdmin();',
      '    }',
      '    match /app_config/{docId} {',
      '      allow read: if true;',
      '      allow write: if isAdmin();',
      '    }',
      '  }',
      '}',
    ].join('\n');
  }

  function init() {
    loadConfig();
    syncNativePollerConfig();

    global.addEventListener('online', () => {
      if (isSignedIn()) {
        runtimeStatus = config.lastError ? 'error' : 'synced';
        emit();
        if (config.autoSync) scheduleAutoSync();
        checkIncomingPushes();
      }
    });
    global.addEventListener('offline', () => {
      if (isSignedIn()) {
        runtimeStatus = 'offline';
        emit();
      }
    });

    if (pushTimer) clearInterval(pushTimer);
    pushTimer = setInterval(checkIncomingPushes, 60000);
    if (isSignedIn()) {
      setTimeout(checkIncomingPushes, 3000);
    }
    emit();
  }

  HF.FirebaseSync = {
    init,
    isConfigured,
    isSignedIn,
    isAdmin,
    isAndroidApp,
    getStatus,
    parseFirebaseSnippet,
    saveProjectConfig,
    signUp,
    signIn,
    sendPasswordReset,
    signOut,
    backupNow,
    restoreFromCloud,
    scheduleAutoSync,
    fetchAllUsers,
    sendAdminPush,
    fetchRecentPushes,
    checkIncomingPushes,
    rawHttpGet,
    publishAppRelease,
    getFirestoreRules,
    subscribe,
    _onNativeHttpResponse,
  };

  // Alias for backward compatibility with MainActivity callback string if ever needed
  HF.CloudSync = { _onNativeHttpResponse };
})(window);
