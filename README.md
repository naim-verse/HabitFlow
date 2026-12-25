# HabitFlow — Habit Tracker & Task Management App

A modern, responsive, offline-first **Habit Tracker & Task Management** application built with **Vanilla JavaScript (zero build step, zero CDN dependencies) + CSS3 Design Tokens + Inline SVG Icons & Charts + LocalStorage**.

Open `index.html` directly in any modern browser (works on both `file://` and `http://` origins).

---

## 1. Data Model / Schema

All state is stored under the `habitflow_state_v1` key in `localStorage` with schema validation and normalization in [`js/schema.js`](js/schema.js).

### `Habit` (`habits[]`)
| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique identifier (`hab_...`) |
| `name` | `string` | Habit title |
| `description` | `string` | Optional cue / motivation |
| `type` | `'boolean' \| 'measurable' \| 'timer' \| 'quit'` | Tracking type |
| `category` | `string` | `Health`, `Productivity`, `Mindfulness`, `Learning`, `Fitness` |
| `icon` | `string` | Emoji icon |
| `color` | `string` | Hex accent color |
| `timeOfDay` | `'morning' \| 'afternoon' \| 'evening' \| 'anytime'` | Routine grouping |
| `frequency` | `{ kind, daysOfWeek?, targetPerPeriod?, intervalDays? }` | `daily`, `specific_days`, `times_per_week`, `times_per_month`, `interval` |
| `targetValue` | `number` | Target count (`measurable`) or minutes (`timer`) |
| `unit` | `string` | e.g. `glasses`, `pages`, `mins` |
| `timerPreset` | `{ mode, workMins, breakMins }` | `countdown`, `pomodoro`, or `stopwatch` defaults |
| `reminder` | `{ enabled: boolean, time: "HH:MM" }` | Custom reminder time |
| `restDays` | `number[]` | Optional per-habit rest weekdays (`0=Sun..6=Sat`) |
| `archived` | `boolean` | Archive state |
| `createdAt` | `YYYY-MM-DD` | Local creation date |
| `order` | `number` | Display order |

### `LogEntry` (`logs[YYYY-MM-DD][habitId]`)
| Field | Type | Description |
| --- | --- | --- |
| `habitId` | `string` | Linked habit ID |
| `date` | `YYYY-MM-DD` | Local calendar date |
| `status` | `'completed' \| 'partial' \| 'skipped' \| 'slipped' \| 'frozen'` | Check-in state |
| `value` | `number` | Count or minutes logged |
| `note` | `string` | Reflection / quick note |
| `mood` | `string` | Optional mood emoji |
| `updatedAt` | `string` | ISO timestamp |

### `Task` (`tasks[]`)
| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique identifier (`tsk_...`) |
| `title` | `string` | Task title |
| `notes` | `string` | Optional task notes |
| `priority` | `'high' \| 'medium' \| 'low'` | Priority level |
| `category` | `string` | Category tag |
| `dueDate` | `YYYY-MM-DD \| ''` | Due date |
| `recurrence` | `'none' \| 'daily' \| 'weekly' \| 'monthly'` | Auto-advances due date on completion |
| `completed` | `boolean` | Completion flag |
| `completedAt` | `YYYY-MM-DD \| null` | Local completion date |
| `subtasks` | `Array<{ id, title, completed }>` | Checklist items |
| `createdAt` | `YYYY-MM-DD` | Creation date |

### `Settings` (`settings`)
| Field | Type | Description |
| --- | --- | --- |
| `theme` | `'light' \| 'dark'` | UI theme |
| `gamificationEnabled` | `boolean` | Badges & confetti toggle |
| `streakFreezesAvailable` | `number` | Remaining streak freezes |
| `streakFreezesUsedTotal` | `number` | Historical freezes used |
| `globalRestDays` | `number[]` | Rest weekdays (`0=Sun..6=Sat`) |
| `notificationsEnabled` | `boolean` | In-app/browser reminders toggle |
| `soundEnabled` | `boolean` | Timer chime toggle |
| `weekStartsOn` | `0 \| 1` | Sunday (`0`) or Monday (`1`) |
| `schemaVersion` | `1` | Schema version |

---

## 2. Navigation Structure
- **Today View**: Greeting, date switcher, animated Daily Completion Ring, Search & Filters, Time-of-Day routine groups (Morning, Afternoon, Evening, Anytime), and Today's Tasks with inline subtasks.
- **Manager View**: Segmented **Habits Manager** and **Tasks Manager** with full CRUD, archiving, sorting, filtering, and inline subtask editing.
- **Analytics View**: KPI cards, GitHub-style Activity Heatmap (`90 Days` / `Year`), Habit Insights (Most Consistent, Needs Attention, Best Day of Week, Category Breakdown), Completion Rate Chart (`7D` / `30D` / `All-Time`, `Bar` / `Line`), Milestones & Badges, and Interactive Monthly Calendar with click-to-edit retroactive check-ins.
- **Settings View**: Light/Dark theme, Gamification toggle, Week Start day, Streak Freezes & Global Rest Days, Reminders & Audio chimes, JSON/CSV Export & Import, Reset to Sample Data, and Clear All Data.

---

## 3. Running Locally
1. **Direct file open**: Double-click `index.html` in your file explorer.
2. **Optional local server** (recommended if testing Browser Notifications):
   ```powershell
   cd HabitTracker
   python -m http.server 8080
   ```
   Then visit `http://localhost:8080`.

---

## 4. Android APK
A signed, installable Android APK wrapping HabitFlow in a native WebView shell is included at **`HabitFlow.apk`** (`com.habitflow.app`, min Android 7.0 / API 24, target API 35).

- **Install on your phone**: Copy `HabitFlow.apk` to your Android device and open it (allow "Install unknown apps" when prompted), or via ADB:
  ```powershell
  adb install -r HabitFlow.apk
  ```
- **Rebuild after editing web files**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File android\build-apk.ps1
  ```
- **Native features wired via `AndroidBridge`**:
  - Status/navigation bar color adapts automatically to Light/Dark Mode.
  - Export JSON/CSV uses Android's native Save dialog (no storage permissions required).
  - Import JSON/CSV opens Android's native file picker.
  - Hardware Back button closes modals first, then returns to the Today view before exiting.
  - All data stays offline-first inside the app's WebView `localStorage`.
