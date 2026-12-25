/**
 * HabitFlow — Settings & Data Portability View
 * Theme toggle, Gamification toggle, Streak Freezes & Global Rest Days,
 * Reminders/Chime settings, JSON/CSV Export & Import, Reset/Clear Data.
 */
(function (global) {
  'use strict';

  const HF = global.HabitFlow;
  const esc = HF.escapeHtml;

  function render(container, state) {
    const s = state.settings;
    const notifPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

    container.innerHTML =
      '<div class="page-container view-enter">' +
        '<div class="page-header">' +
          '<div>' +
            '<h1 class="page-title">Settings</h1>' +
            '<p class="page-subtitle">Personalize appearance, motivation features, rest days, and offline backups.</p>' +
          '</div>' +
        '</div>' +

        '<section class="card">' +
          '<div class="card-header"><h2 class="card-title">Appearance & Experience</h2></div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Color Theme</div>' +
              '<div class="setting-desc">Switch between crisp Light Mode and calm Dark Mode.</div>' +
            '</div>' +
            '<div class="segmented">' +
              '<button type="button" class="seg-btn' + (s.theme === 'light' ? ' active' : '') + '" data-theme-set="light">' + HF.icon('sun', 14) + ' Light</button>' +
              '<button type="button" class="seg-btn' + (s.theme === 'dark' ? ' active' : '') + '" data-theme-set="dark">' + HF.icon('moon', 14) + ' Dark</button>' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Gamification & Milestones</div>' +
              '<div class="setting-desc">Show achievement badges in Analytics and subtle confetti celebrations when checking off habits.</div>' +
            '</div>' +
            '<label class="switch' + (s.gamificationEnabled ? ' checked' : '') + '">' +
              '<input type="checkbox" id="set-gamification"' + (s.gamificationEnabled ? ' checked' : '') + '>' +
              '<span class="switch-knob"></span>' +
            '</label>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Week Starts On</div>' +
              '<div class="setting-desc">Applies to calendars, heatmaps, and weekly habit frequency targets.</div>' +
            '</div>' +
            '<select id="set-weekstart" class="select-input">' +
              '<option value="1"' + (s.weekStartsOn === 1 ? ' selected' : '') + '>Monday</option>' +
              '<option value="0"' + (s.weekStartsOn === 0 ? ' selected' : '') + '>Sunday</option>' +
            '</select>' +
          '</div>' +
        '</section>' +

        '<section class="card">' +
          '<div class="card-header"><h2 class="card-title">Streaks, Freezes & Rest Days</h2></div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Streak Freezes Available</div>' +
              '<div class="setting-desc">Use freezes on missed days to protect your streak momentum. Used total: ' + s.streakFreezesUsedTotal + '.</div>' +
            '</div>' +
            '<div class="stepper">' +
              '<button type="button" class="stepper-btn" id="set-freeze-minus">-</button>' +
              '<span class="stepper-val">' + HF.icon('snowflake', 13) + ' ' + s.streakFreezesAvailable + '</span>' +
              '<button type="button" class="stepper-btn" id="set-freeze-plus">+</button>' +
            '</div>' +
          '</div>' +
          '<div class="setting-row" style="align-items:flex-start">' +
            '<div>' +
              '<div class="setting-title">Global Rest Days</div>' +
              '<div class="setting-desc">Scheduled days off apply to all habits and never break streaks.</div>' +
            '</div>' +
            '<div class="day-pills">' +
              [1, 2, 3, 4, 5, 6, 0].map((d) =>
                '<button type="button" class="day-pill' + (s.globalRestDays.includes(d) ? ' selected' : '') + '" data-grest="' + d + '">' +
                  HF.DAYS_SHORT[d].slice(0, 2) +
                '</button>'
              ).join('') +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="card">' +
          '<div class="card-header"><h2 class="card-title">Reminders & Audio</h2></div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">In-App Reminders</div>' +
              '<div class="setting-desc">Show a quick reminder toast when a habit hits its scheduled reminder time while the app is open.</div>' +
            '</div>' +
            '<label class="switch' + (s.notificationsEnabled ? ' checked' : '') + '">' +
              '<input type="checkbox" id="set-notif"' + (s.notificationsEnabled ? ' checked' : '') + '>' +
              '<span class="switch-knob"></span>' +
            '</label>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Browser Notification Permission</div>' +
              '<div class="setting-desc">Current status: <strong>' + esc(notifPerm) + '</strong></div>' +
            '</div>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="set-notif-perm"' + (notifPerm === 'granted' || notifPerm === 'unsupported' ? ' disabled' : '') + '>' +
              HF.icon('bell', 14) + ' ' + (notifPerm === 'granted' ? 'Enabled' : notifPerm === 'unsupported' ? 'Unsupported' : 'Allow Notifications') +
            '</button>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Timer Completion Chime</div>' +
              '<div class="setting-desc">Play a gentle chime when countdown or Pomodoro sessions end.</div>' +
            '</div>' +
            '<label class="switch' + (s.soundEnabled ? ' checked' : '') + '">' +
              '<input type="checkbox" id="set-sound"' + (s.soundEnabled ? ' checked' : '') + '>' +
              '<span class="switch-knob"></span>' +
            '</label>' +
          '</div>' +
        '</section>' +

        '<section class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Data Persistence & Portability</h2>' +
              '<p class="card-desc">All data is stored offline-first in your browser\'s LocalStorage (' + state.habits.length + ' habits, ' + Object.keys(state.logs).length + ' days logged, ' + state.tasks.length + ' tasks).</p>' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">JSON Full Backup</div>' +
              '<div class="setting-desc">Export or restore habits, logs, tasks, and settings.</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-exp-json">' + HF.icon('download', 14) + ' Export JSON</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-imp-json-btn">' + HF.icon('upload', 14) + ' Import JSON</button>' +
              '<input type="file" id="set-imp-json-file" accept=".json,application/json" style="display:none">' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">CSV Habit Logs</div>' +
              '<div class="setting-desc">Spreadsheet-friendly export and import for habit check-in history.</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-exp-csv">' + HF.icon('download', 14) + ' Export CSV</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-imp-csv-btn">' + HF.icon('upload', 14) + ' Import CSV</button>' +
              '<input type="file" id="set-imp-csv-file" accept=".csv,text/csv" style="display:none">' +
            '</div>' +
          '</div>' +
          '<div class="setting-row">' +
            '<div>' +
              '<div class="setting-title">Reset Workspace</div>' +
              '<div class="setting-desc">Reload the 140-day realistic sample dataset or start completely blank.</div>' +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="set-reset-sample">Reset to Sample Data</button>' +
              '<button type="button" class="btn btn-danger btn-sm" id="set-clear-all">Clear All Data</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>';

    // Bindings
    container.querySelectorAll('[data-theme-set]').forEach((b) => {
      b.addEventListener('click', () => {
        HF.Store.updateSettings({ theme: b.getAttribute('data-theme-set') });
      });
    });

    container.querySelector('#set-gamification').addEventListener('change', (e) => {
      HF.Store.updateSettings({ gamificationEnabled: e.target.checked });
      HF.UI.toast(e.target.checked ? 'Gamification enabled.' : 'Gamification hidden.', 'info');
    });

    container.querySelector('#set-weekstart').addEventListener('change', (e) => {
      HF.Store.updateSettings({ weekStartsOn: Number(e.target.value) === 0 ? 0 : 1 });
    });

    container.querySelector('#set-freeze-minus').addEventListener('click', () => {
      HF.Store.updateSettings({ streakFreezesAvailable: Math.max(0, state.settings.streakFreezesAvailable - 1) });
    });
    container.querySelector('#set-freeze-plus').addEventListener('click', () => {
      HF.Store.updateSettings({ streakFreezesAvailable: Math.min(99, state.settings.streakFreezesAvailable + 1) });
    });

    container.querySelectorAll('[data-grest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = Number(btn.getAttribute('data-grest'));
        const cur = state.settings.globalRestDays.slice();
        const idx = cur.indexOf(d);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(d);
        HF.Store.updateSettings({ globalRestDays: cur });
      });
    });

    container.querySelector('#set-notif').addEventListener('change', (e) => {
      HF.Store.updateSettings({ notificationsEnabled: e.target.checked });
    });
    container.querySelector('#set-sound').addEventListener('change', (e) => {
      HF.Store.updateSettings({ soundEnabled: e.target.checked });
    });
    const permBtn = container.querySelector('#set-notif-perm');
    if (permBtn) {
      permBtn.addEventListener('click', () => {
        HF.Reminders.requestPermission().then((res) => {
          HF.UI.toast('Notification permission: ' + res, 'info');
          render(container, HF.Store.getState());
        });
      });
    }

    container.querySelector('#set-exp-json').addEventListener('click', () => {
      const fn = HF.Store.exportJSON();
      HF.UI.toast('Exported ' + fn, 'success');
    });
    container.querySelector('#set-exp-csv').addEventListener('click', () => {
      const fn = HF.Store.exportCSV();
      HF.UI.toast('Exported ' + fn, 'success');
    });

    const jsonInput = container.querySelector('#set-imp-json-file');
    container.querySelector('#set-imp-json-btn').addEventListener('click', () => jsonInput.click());
    jsonInput.addEventListener('change', () => {
      const file = jsonInput.files && jsonInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const summary = HF.Store.importJSON(String(reader.result));
          HF.UI.toast('Imported ' + summary.habits + ' habits, ' + summary.logsDays + ' days, and ' + summary.tasks + ' tasks.', 'success');
        } catch (err) {
          HF.UI.toast('JSON Import failed: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
      jsonInput.value = '';
    });

    const csvInput = container.querySelector('#set-imp-csv-file');
    container.querySelector('#set-imp-csv-btn').addEventListener('click', () => csvInput.click());
    csvInput.addEventListener('change', () => {
      const file = csvInput.files && csvInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const summary = HF.Store.importCSV(String(reader.result));
          HF.UI.toast('Imported ' + summary.importedLogs + ' log entries' + (summary.createdHabits ? ' (' + summary.createdHabits + ' new habits)' : '') + '.', 'success');
        } catch (err) {
          HF.UI.toast('CSV Import failed: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
      csvInput.value = '';
    });

    container.querySelector('#set-reset-sample').addEventListener('click', () => {
      HF.UI.confirmDialog(
        'Reset to Sample Data',
        'Replace your current data with the realistic 140-day demo dataset?',
        'Reset Data',
        () => {
          HF.Store.resetToSampleData();
          HF.UI.toast('Sample data restored!', 'success');
        },
        false
      );
    });

    container.querySelector('#set-clear-all').addEventListener('click', () => {
      HF.UI.confirmDialog(
        'Clear All Data',
        'This will permanently remove all habits, logs, and tasks from this browser.',
        'Clear Everything',
        () => {
          HF.Store.clearAllData();
          HF.UI.toast('All data cleared.', 'info');
        },
        true
      );
    });
  }

  HF.SettingsView = { render };
})(window);
