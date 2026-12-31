# Chhondo · ছন্দ — Habit Tracker & Task Manager (v3.1.0)

A calm, clean, customizable **Habit Tracker & Task Manager** built with **Vanilla JavaScript (zero build step, zero CDN dependencies) + Dynamic CSS3 Themes + Inline SVG Charts + LocalStorage + Firebase Auth/Firestore + Native Android Zero-Delay Alarms**.

---

## What's New in v3.0.0
- **Categorized Settings Hub**: Clean grouped menu with dedicated sub-pages (**Profile**, **Firebase & Cloud Sync**, **Theme & Colors**, **Categories**, **Rearrange**, **General**, **Reminders & Audio**, **Archive**, **Data & Backup**, **Learn How to Use**, **About**).
- **Clean 4-Tab Navigation**: Bottom bar simplified to **Today · Manager · Analytics · Settings** (Profile lives inside **Settings → Profile** and via the topbar/sidebar avatar).
- **Larger, Easier-to-Read Fonts**: Upgraded base typography (`15.5px` body, larger titles, pills, buttons, and trimmed filler text).
- **Starts Clean & Empty**: Fresh installs start completely blank (no 140-day sample data auto-loaded). Sample data can be loaded anytime via **Settings → Data & Backup → Load Sample**.
- **Custom Categories**: Add, edit, recolor, and delete your own categories (**Settings → Categories**).
- **Rearrange Habits & Tasks**: Reorder items via `↑`/`↓` buttons or drag-and-drop (**Settings → Rearrange**).
- **Customizable Color Combinations**: 7 curated palettes (Emerald, Ocean Teal, Royal Blue, Sunset Amber, Rose Berry, Deep Violet, Minimal Slate) + custom hex color picker (Light & Dark mode).
- **Firebase Sync & Admin Push Notifications**: Email/Password Auth, automatic Firestore backup (`users/{uid}`), **Admin Push Center** (`push_messages`) to send alerts to all users or a specific user, and native Android background delivery (`FirebasePushPoller`).

---

## Firebase & Admin Push Setup (Complete Guide)
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project (e.g., `my-chhondo-app`).
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create **Firestore Database** (Production mode).
4. Open **Firestore → Rules**, paste the rules below (replacing `YOUR_ADMIN_EMAIL@gmail.com` with your Gmail), and click **Publish**:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       function isAdmin() {
         return request.auth != null
           && request.auth.token.email == 'YOUR_ADMIN_EMAIL@gmail.com';
       }
       match /users/{userId} {
         allow read, write: if request.auth != null && (request.auth.uid == userId || isAdmin());
       }
       match /push_messages/{msgId} {
         allow read: if request.auth != null;
         allow create, update, delete: if isAdmin();
       }
       match /app_config/{docId} {
         allow read: if true;
         allow write: if isAdmin();
       }
     }
   }
   ```
5. Go to **Project Settings → Your apps → Web (`</>`)**, copy `apiKey` and `projectId`.
6. Paste them either:
   - Inside the app: **Settings → Firebase & Cloud Sync → Firebase Project Setup** (+ your Admin Email), **OR**
   - Copy [`js/firebaseConfig.js`](js/firebaseConfig.js) to `js/firebaseConfig.local.js` (gitignored — never commit real keys to `js/firebaseConfig.js`) and fill in your credentials before building `Chhondo.apk` so every user automatically connects to your Firebase project!
7. Sign up using your Admin Email → the **Admin Push Center** unlocks automatically, allowing you to view users and send push notifications to **All Users** or any individual user.

---

## Build Android APK (`Chhondo.apk`)
```powershell
powershell -ExecutionPolicy Bypass -File android\build-apk.ps1
```
Output: **`Chhondo.apk`** (`com.chhondo.app`, `versionCode=6`, `v3.1.0`).
