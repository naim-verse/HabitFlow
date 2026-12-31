/**
 * Chhondo (ছন্দ) — Shared Namespace & Pure Utilities
 * Zero-dependency helpers shared across classic <script defer> modules
 * so the app works seamlessly on both file:// and http:// origins.
 */
(function (global) {
  'use strict';

  const HF = (global.HabitFlow = global.HabitFlow || {});
  global.Chhondo = HF;

  // ── Unique ID generator ──────────────────────────────────────────────
  HF.uid = function uid(prefix) {
    const p = prefix || 'id';
    const rand = Math.random().toString(36).slice(2, 8);
    const ts = Date.now().toString(36);
    return p + '_' + ts + '_' + rand;
  };

  // ── Safe HTML escaping ───────────────────────────────────────────────
  HF.escapeHtml = function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  HF.clamp = function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  };

  HF.deepClone = function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  // ── Local Calendar Date Helpers (NEVER use toISOString().slice(0,10)) ─
  HF.pad2 = function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  };

  HF.toDateStr = function toDateStr(date) {
    return (
      date.getFullYear() +
      '-' +
      HF.pad2(date.getMonth() + 1) +
      '-' +
      HF.pad2(date.getDate())
    );
  };

  HF.todayStr = function todayStr() {
    return HF.toDateStr(new Date());
  };

  HF.parseDate = function parseDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return new Date();
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2]);
  };

  HF.isValidDateStr = function isValidDateStr(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const d = HF.parseDate(str);
    return HF.toDateStr(d) === str;
  };

  HF.addDays = function addDays(dateStr, delta) {
    const d = HF.parseDate(dateStr);
    d.setDate(d.getDate() + delta);
    return HF.toDateStr(d);
  };

  HF.addMonths = function addMonths(dateStr, delta) {
    const d = HF.parseDate(dateStr);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
    return HF.toDateStr(d);
  };

  HF.diffDays = function diffDays(aStr, bStr) {
    // Returns (b - a) in calendar days, DST-safe using UTC midnight of local components
    const a = HF.parseDate(aStr);
    const b = HF.parseDate(bStr);
    const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86400000);
  };

  HF.getWeekday = function getWeekday(dateStr) {
    // 0 = Sun, 1 = Mon, ..., 6 = Sat
    return HF.parseDate(dateStr).getDay();
  };

  HF.getStartOfWeek = function getStartOfWeek(dateStr, weekStartsOn) {
    const start = weekStartsOn === 0 ? 0 : 1;
    const dow = HF.getWeekday(dateStr);
    const diff = (dow - start + 7) % 7;
    return HF.addDays(dateStr, -diff);
  };

  HF.getMonthKey = function getMonthKey(dateStr) {
    return dateStr.slice(0, 7);
  };

  HF.getDaysInMonth = function getDaysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  };

  HF.currentHHMM = function currentHHMM() {
    const now = new Date();
    return HF.pad2(now.getHours()) + ':' + HF.pad2(now.getMinutes());
  };

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  HF.MONTHS_SHORT = MONTHS_SHORT;
  HF.MONTHS_LONG = MONTHS_LONG;
  HF.DAYS_SHORT = DAYS_SHORT;
  HF.DAYS_LONG = DAYS_LONG;

  HF.formatDateDisplay = function formatDateDisplay(dateStr, style) {
    if (!dateStr) return '';
    const d = HF.parseDate(dateStr);
    const dow = DAYS_SHORT[d.getDay()];
    const mon = MONTHS_SHORT[d.getMonth()];
    const day = d.getDate();
    const year = d.getFullYear();
    if (style === 'full') {
      return DAYS_LONG[d.getDay()] + ', ' + MONTHS_LONG[d.getMonth()] + ' ' + day + ', ' + year;
    }
    if (style === 'long') {
      return dow + ', ' + mon + ' ' + day + ', ' + year;
    }
    if (style === 'monthYear') {
      return MONTHS_LONG[d.getMonth()] + ' ' + year;
    }
    if (style === 'shortYear') {
      return mon + ' ' + day + ', ' + year;
    }
    return mon + ' ' + day;
  };

  HF.formatRelativeDate = function formatRelativeDate(dateStr, todayStr) {
    const t = todayStr || HF.todayStr();
    if (!dateStr) return 'No due date';
    const diff = HF.diffDays(t, dateStr);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff < -1) return Math.abs(diff) + 'd overdue';
    if (diff <= 6) return DAYS_SHORT[HF.getWeekday(dateStr)];
    return HF.formatDateDisplay(dateStr, 'short');
  };

  HF.formatGreeting = function formatGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  HF.formatDuration = function formatDuration(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return HF.pad2(hrs) + ':' + HF.pad2(mins) + ':' + HF.pad2(secs);
    }
    return HF.pad2(mins) + ':' + HF.pad2(secs);
  };

  HF.formatTime12 = function formatTime12(hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
    const parts = hhmm.split(':').map(Number);
    const h = parts[0];
    const m = parts[1];
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + HF.pad2(m) + ' ' + suffix;
  };

  HF.formatFrequencyLabel = function formatFrequencyLabel(freq) {
    if (!freq) return 'Daily';
    switch (freq.kind) {
      case 'daily':
        return 'Daily';
      case 'specific_days': {
        const days = (freq.daysOfWeek || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
        if (days.length === 7) return 'Daily';
        if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return 'Weekdays';
        if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
        return days.map((d) => DAYS_SHORT[d]).join(', ');
      }
      case 'times_per_week':
        return (freq.targetPerPeriod || 3) + 'x / week';
      case 'times_per_month':
        return (freq.targetPerPeriod || 8) + 'x / month';
      case 'interval':
        return freq.intervalDays === 1 ? 'Daily' : 'Every ' + (freq.intervalDays || 2) + ' days';
      default:
        return 'Daily';
    }
  };
})(window);
