/**
 * Chhondo (ছন্দ) — App Lock (Salted SHA-256 4-digit PIN + Android Device Unlock)
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const LOCK_KEY = 'chhondo_lock_v1';
  const PIN_SALT = 'chhondo_pin_v1:';

  let config = {
    enabled: false,
    pinHash: '',
    timeoutSec: 0, // 0 = immediate | 60 = 1m | 300 = 5m
    useDeviceAuth: false,
  };

  let locked = false;
  let webHiddenAtMs = 0;
  let pinBuffer = '';

  // Pure-JS SHA-256 (works reliably on file:// & Android WebView)
  function sha256Hex(asciiStr) {
    function rr(v, n) { return (v >>> n) | (v << (32 - n)); }
    const maxW = Math.pow(2, 32);
    const words = [];
    const bitLen = asciiStr.length * 8;
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const k = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
    ];
    let s = asciiStr + '\x80';
    while ((s.length % 64) - 56) s += '\x00';
    for (let i = 0; i < s.length; i++) words[i >> 2] |= s.charCodeAt(i) << (((3 - i) % 4) * 8);
    words[words.length] = (bitLen / maxW) | 0;
    words[words.length] = bitLen;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const old = h.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = h[0], e = h[4];
        const t1 = (h[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & h[5]) ^ (~e & h[6])) + k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0)) | 0;
        const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]))) | 0;
        h.unshift((t1 + t2) | 0);
        h[4] = (h[4] + t1) | 0;
        h.pop();
      }
      for (let i = 0; i < 8; i++) h[i] = (h[i] + old[i]) | 0;
    }
    return h.map((v) => ('00000000' + (v >>> 0).toString(16)).slice(-8)).join('');
  }

  function hashPin(pin) {
    return sha256Hex(PIN_SALT + String(pin));
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (raw) config = Object.assign({}, config, JSON.parse(raw));
    } catch (_e) {}
  }

  function saveConfig() {
    try {
      localStorage.setItem(LOCK_KEY, JSON.stringify(config));
    } catch (_e) {}
  }

  function hasDeviceLock() {
    try {
      return Boolean(global.AndroidBridge && typeof global.AndroidBridge.hasDeviceLock === 'function' && global.AndroidBridge.hasDeviceLock());
    } catch (_e) {
      return false;
    }
  }

  function getConfig() {
    return Object.assign({}, config);
  }

  function isLocked() {
    return locked;
  }

  function verifyPin(pin) {
    return Boolean(config.pinHash && hashPin(pin) === config.pinHash);
  }

  function enableWithPin(pin) {
    config.enabled = true;
    config.pinHash = hashPin(pin);
    saveConfig();
  }

  function changePin(newPin) {
    config.pinHash = hashPin(newPin);
    saveConfig();
  }

  function disable() {
    config.enabled = false;
    config.pinHash = '';
    locked = false;
    pinBuffer = '';
    const root = document.getElementById('lock-screen-root');
    if (root) root.innerHTML = '';
    saveConfig();
  }

  function setOptions(patch) {
    if (typeof patch.timeoutSec === 'number') config.timeoutSec = patch.timeoutSec;
    if (typeof patch.useDeviceAuth === 'boolean') config.useDeviceAuth = patch.useDeviceAuth;
    saveConfig();
  }

  function unlock() {
    locked = false;
    pinBuffer = '';
    const root = document.getElementById('lock-screen-root');
    if (root) root.innerHTML = '';
    if (HF.Reminders && typeof HF.Reminders.promptIfNeededOnLaunch === 'function') {
      setTimeout(() => HF.Reminders.promptIfNeededOnLaunch(), 400);
    }
  }

  function _onNativeAuthResult(ok) {
    if (ok && locked) unlock();
  }

  function updateDots(root, isError) {
    const dotsWrap = root.querySelector('.lock-dots');
    if (!dotsWrap) return;
    dotsWrap.querySelectorAll('.lock-dot').forEach((d, idx) => {
      d.classList.toggle('filled', !isError && idx < pinBuffer.length);
      d.classList.toggle('error', Boolean(isError));
    });
    if (isError) {
      dotsWrap.classList.remove('shake-x');
      void dotsWrap.offsetWidth;
      dotsWrap.classList.add('shake-x');
    }
  }

  function lockNow() {
    if (!config.enabled || !config.pinHash) return;
    locked = true;
    pinBuffer = '';
    const root = document.getElementById('lock-screen-root');
    if (!root) return;

    const showBio = config.useDeviceAuth && hasDeviceLock();
    const keys = ['1','2','3','4','5','6','7','8','9', showBio ? 'bio' : 'empty', '0', 'del'];

    root.innerHTML =
      '<div class="lock-overlay" id="chhondo-lock-screen" role="dialog" aria-modal="true" aria-label="App Lock">' +
        '<div class="lock-card">' +
          '<img src="assets/chhondo-icon.png" class="lock-logo" alt="Chhondo">' +
          '<div class="lock-title">Chhondo · ছন্দ</div>' +
          '<div class="lock-sub" id="lock-msg">Enter your 4-digit PIN</div>' +
          '<div class="lock-dots">' +
            '<span class="lock-dot"></span><span class="lock-dot"></span><span class="lock-dot"></span><span class="lock-dot"></span>' +
          '</div>' +
          '<div class="lock-keypad">' +
            keys.map((k) => {
              if (k === 'empty') return '<div></div>';
              if (k === 'bio') return '<button type="button" class="lock-key ghost" data-lkey="bio" aria-label="Fingerprint unlock">' + HF.icon('fingerprint', 28) + '</button>';
              if (k === 'del') return '<button type="button" class="lock-key ghost" data-lkey="del" aria-label="Backspace">' + HF.icon('backspace', 24) + '</button>';
              return '<button type="button" class="lock-key" data-lkey="' + k + '">' + k + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>';

    root.querySelectorAll('[data-lkey]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-lkey');
        if (k === 'bio') {
          if (global.AndroidBridge && typeof global.AndroidBridge.authenticateDevice === 'function') {
            global.AndroidBridge.authenticateDevice();
          }
          return;
        }
        if (k === 'del') {
          pinBuffer = pinBuffer.slice(0, -1);
          updateDots(root, false);
          return;
        }
        if (pinBuffer.length >= 4) return;
        pinBuffer += k;
        updateDots(root, false);

        if (pinBuffer.length === 4) {
          if (verifyPin(pinBuffer)) {
            setTimeout(unlock, 120);
          } else {
            root.querySelector('#lock-msg').textContent = 'Wrong PIN — try again';
            updateDots(root, true);
            setTimeout(() => {
              pinBuffer = '';
              updateDots(root, false);
            }, 380);
          }
        }
      });
    });

    if (showBio && global.AndroidBridge && typeof global.AndroidBridge.authenticateDevice === 'function') {
      setTimeout(() => global.AndroidBridge.authenticateDevice(), 300);
    }
  }

  function onResume(elapsedSec) {
    if (!config.enabled || !config.pinHash || locked) return;
    if ((Number(elapsedSec) || 0) >= (Number(config.timeoutSec) || 0)) {
      lockNow();
    }
  }

  function openPinSetupModal(mode, onSuccess) {
    // mode: 'enable' | 'change' | 'disable'
    let step = mode === 'enable' ? 'new' : 'verify';
    let firstPin = '';
    let buf = '';

    const titles = {
      verify: 'Enter Current PIN',
      new: 'Create 4-Digit PIN',
      confirm: 'Confirm New PIN',
    };

    const root = HF.UI.openModal(
      '<div class="modal-header">' +
        '<h3 class="modal-title" id="pin-modal-title">' + titles[step] + '</h3>' +
        '<button type="button" class="btn-icon sm" data-modal-close aria-label="Close">' + HF.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="modal-body" style="align-items:center;gap:14px">' +
        '<div id="pin-modal-sub" style="font-size:13px;color:var(--text-muted)">Keep your habits private</div>' +
        '<div class="lock-dots" id="pin-modal-dots">' +
          '<span class="lock-dot"></span><span class="lock-dot"></span><span class="lock-dot"></span><span class="lock-dot"></span>' +
        '</div>' +
        '<div class="lock-keypad">' +
          ['1','2','3','4','5','6','7','8','9','','0','del'].map((k) => {
            if (!k) return '<div></div>';
            if (k === 'del') return '<button type="button" class="lock-key ghost" data-pkey="del">' + HF.icon('backspace', 22) + '</button>';
            return '<button type="button" class="lock-key" data-pkey="' + k + '">' + k + '</button>';
          }).join('') +
        '</div>' +
      '</div>',
      { size: 'narrow' }
    );

    const refreshDots = (err) => {
      const wrap = root.querySelector('#pin-modal-dots');
      if (!wrap) return;
      wrap.querySelectorAll('.lock-dot').forEach((d, idx) => {
        d.classList.toggle('filled', !err && idx < buf.length);
        d.classList.toggle('error', Boolean(err));
      });
      if (err) { wrap.classList.remove('shake-x'); void wrap.offsetWidth; wrap.classList.add('shake-x'); }
    };

    const failStep = (msg) => {
      root.querySelector('#pin-modal-sub').textContent = msg;
      refreshDots(true);
      setTimeout(() => { buf = ''; refreshDots(false); }, 360);
    };

    root.querySelectorAll('[data-pkey]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-pkey');
        if (k === 'del') { buf = buf.slice(0, -1); refreshDots(false); return; }
        if (buf.length >= 4) return;
        buf += k;
        refreshDots(false);
        if (buf.length < 4) return;

        setTimeout(() => {
          if (step === 'verify') {
            if (!verifyPin(buf)) return failStep('Incorrect PIN — try again');
            if (mode === 'disable') {
              disable();
              HF.UI.closeModal();
              if (onSuccess) onSuccess();
              return;
            }
            step = 'new';
            buf = '';
            root.querySelector('#pin-modal-title').textContent = titles.new;
            root.querySelector('#pin-modal-sub').textContent = 'Enter a new 4-digit PIN';
            refreshDots(false);
          } else if (step === 'new') {
            firstPin = buf;
            step = 'confirm';
            buf = '';
            root.querySelector('#pin-modal-title').textContent = titles.confirm;
            root.querySelector('#pin-modal-sub').textContent = 'Re-enter your 4-digit PIN';
            refreshDots(false);
          } else if (step === 'confirm') {
            if (buf !== firstPin) {
              step = 'new';
              firstPin = '';
              root.querySelector('#pin-modal-title').textContent = titles.new;
              return failStep('PINs did not match — start again');
            }
            if (mode === 'enable') enableWithPin(buf);
            else changePin(buf);
            HF.UI.closeModal();
            if (onSuccess) onSuccess();
          }
        }, 100);
      });
    });
  }

  function init() {
    loadConfig();
    if (config.enabled && config.pinHash) {
      lockNow();
    }
    // Web browser fallback visibility timer
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        webHiddenAtMs = Date.now();
      } else if (webHiddenAtMs > 0) {
        const elapsedSec = Math.floor((Date.now() - webHiddenAtMs) / 1000);
        webHiddenAtMs = 0;
        onResume(elapsedSec);
      }
    });
  }

  HF.AppLock = {
    init,
    getConfig,
    isLocked,
    hasDeviceLock,
    lockNow,
    onResume,
    verifyPin,
    enableWithPin,
    changePin,
    disable,
    setOptions,
    openPinSetupModal,
    _onNativeAuthResult,
  };
})(window);
