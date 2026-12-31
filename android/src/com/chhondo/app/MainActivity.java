package com.chhondo.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

public class MainActivity extends Activity {

    private static final int REQ_OPEN_FILE = 1001;
    private static final int REQ_SAVE_FILE = 1002;
    private static final int REQ_POST_NOTIFICATIONS = 1003;
    private static final int REQ_DEVICE_AUTH = 1004;
    private static final String MIRROR_FILENAME = "chhondo_state_backup.json";

    private FrameLayout rootLayout;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingSaveContent;
    private volatile ServerSocket activeOAuthSocket;
    private long pausedAtMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#f6f8f5"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#f6f8f5"));
        configureWebView(webView);

        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        // Handle edge-to-edge system bars, display cutouts, and soft keyboard cleanly on Android 10–16
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            rootLayout.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets sys = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                );
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                int bottom = Math.max(sys.bottom, ime.bottom);
                v.setPadding(sys.left, sys.top, sys.right, bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            rootLayout.setFitsSystemWindows(true);
        }

        setContentView(rootLayout);
        applySystemBarTheme(false);
        ReminderScheduler.ensureChannel(this);

        // Automatically prompt notification permission on every launch until granted (Android 13+)
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_POST_NOTIFICATIONS);
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override
    protected void onPause() {
        super.onPause();
        pausedAtMs = System.currentTimeMillis();
    }

    @Override
    protected void onResume() {
        super.onResume();
        long elapsedSec = pausedAtMs > 0 ? Math.max(0L, (System.currentTimeMillis() - pausedAtMs) / 1000L) : 0L;
        pausedAtMs = 0L;
        if (webView != null) {
            webView.evaluateJavascript(
                    "window.HabitFlow && HabitFlow.AppLock && HabitFlow.AppLock.onResume(" + elapsedSec + ");" +
                    "window.HabitFlow && HabitFlow.Reminders && HabitFlow.Reminders.onResume();" +
                    "window.HabitFlow && HabitFlow.FirebaseSync && HabitFlow.FirebaseSync.checkIncomingPushes();",
                    null
            );
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS) {
            boolean granted = grantResults != null && grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.HabitFlow && HabitFlow.Reminders && HabitFlow.Reminders._onNativePermissionResult(" + granted + ");",
                        null
                );
            }
        }
    }

    @SuppressWarnings("SetJavaScriptEnabled")
    private void configureWebView(WebView wv) {
        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        wv.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (Exception ignored) {
                    }
                }
                return false;
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                boolean wantsImages = false;
                if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
                    for (String t : fileChooserParams.getAcceptTypes()) {
                        if (t == null) continue;
                        String low = t.toLowerCase();
                        if (low.startsWith("image/") || ".png".equals(low) || ".jpg".equals(low) || ".jpeg".equals(low) || ".webp".equals(low)) {
                            wantsImages = true;
                            break;
                        }
                    }
                }

                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                if (wantsImages) {
                    intent.setType("image/*");
                } else {
                    intent.setType("*/*");
                    String[] mimeTypes = new String[]{
                            "application/json",
                            "text/csv",
                            "text/comma-separated-values",
                            "text/plain"
                    };
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes);
                }

                try {
                    startActivityForResult(intent, REQ_OPEN_FILE);
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Unable to open file picker.", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });
    }

    private void applySystemBarTheme(boolean isDark) {
        int bgColor = Color.parseColor(isDark ? "#0a110e" : "#f6f8f5");
        int navColor = Color.parseColor(isDark ? "#0d1612" : "#ffffff");
        Window window = getWindow();
        rootLayout.setBackgroundColor(bgColor);
        webView.setBackgroundColor(bgColor);

        window.setStatusBarColor(bgColor);
        window.setNavigationBarColor(navColor);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController ctrl = window.getInsetsController();
            if (ctrl != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                ctrl.setSystemBarsAppearance(isDark ? 0 : mask, mask);
            }
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (isDark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_OPEN_FILE) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
        } else if (requestCode == REQ_SAVE_FILE) {
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null && pendingSaveContent != null) {
                Uri uri = data.getData();
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out != null) {
                        out.write(pendingSaveContent.getBytes(StandardCharsets.UTF_8));
                        out.flush();
                        Toast.makeText(this, "Backup saved successfully.", Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(this, "Failed to save file: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            }
            pendingSaveContent = null;
        } else if (requestCode == REQ_DEVICE_AUTH) {
            final boolean ok = (resultCode == Activity.RESULT_OK);
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.HabitFlow && HabitFlow.AppLock && HabitFlow.AppLock._onNativeAuthResult(" + ok + ");",
                            null
                    );
                }
            });
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        String script = "(function(){" +
                "if (document.querySelector('#chhondo-lock-screen')) { return 'exit'; }" +
                "if (document.querySelector('#hf-modal-backdrop')) {" +
                "  if (window.HabitFlow && HabitFlow.UI) HabitFlow.UI.closeModal();" +
                "  return 'modal';" +
                "}" +
                "var active = document.querySelector('.bnav-item.active, .nav-item.active');" +
                "var id = active ? (active.getAttribute('data-bnav') || active.getAttribute('data-nav')) : 'today';" +
                "if (id === 'settings' && window.HabitFlow && HabitFlow.SettingsView && HabitFlow.SettingsView.isInSubpage && HabitFlow.SettingsView.isInSubpage()) {" +
                "  HabitFlow.SettingsView.goBack();" +
                "  return 'subpage';" +
                "}" +
                "if (id && id !== 'today' && window.HabitFlow && HabitFlow.App) {" +
                "  HabitFlow.App.navigate('today');" +
                "  return 'nav';" +
                "}" +
                "return 'exit';" +
                "})();";

        webView.evaluateJavascript(script, result -> {
            if (result != null && result.contains("exit")) {
                finish();
            }
        });
    }

    private void closeOAuthSocket() {
        ServerSocket sock = activeOAuthSocket;
        activeOAuthSocket = null;
        if (sock != null) {
            try {
                sock.close();
            } catch (Exception ignored) {
            }
        }
    }

    private static Map<String, String> parseQuery(String query) {
        Map<String, String> map = new HashMap<>();
        if (query == null || query.isEmpty()) return map;
        String[] pairs = query.split("&");
        for (String p : pairs) {
            int idx = p.indexOf('=');
            if (idx > 0) {
                try {
                    String k = URLDecoder.decode(p.substring(0, idx), "UTF-8");
                    String v = URLDecoder.decode(p.substring(idx + 1), "UTF-8");
                    map.put(k, v);
                } catch (Exception ignored) {
                }
            }
        }
        return map;
    }

    private void postAuthResultToJs(JSONObject payload) {
        final String jsArg = JSONObject.quote(payload.toString());
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.HabitFlow && HabitFlow.CloudSync && HabitFlow.CloudSync._onNativeAuthResult(" + jsArg + ");",
                        null
                );
            }
        });
    }

    private void postHttpResponseToJs(String requestId, JSONObject payload) {
        final String idArg = JSONObject.quote(requestId);
        final String bodyArg = JSONObject.quote(payload.toString());
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.HabitFlow && HabitFlow.CloudSync && HabitFlow.CloudSync._onNativeHttpResponse(" + idArg + "," + bodyArg + ");",
                        null
                );
            }
        });
    }

    @Override
    protected void onDestroy() {
        closeOAuthSocket();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private class AndroidBridge {
        @JavascriptInterface
        public boolean isAndroidApp() {
            return true;
        }

        @JavascriptInterface
        public void syncReminders(String itemsJson) {
            new Thread(() -> ReminderScheduler.saveAndScheduleAll(MainActivity.this, itemsJson)).start();
        }

        @JavascriptInterface
        public void cancelAllReminders() {
            new Thread(() -> ReminderScheduler.cancelAll(MainActivity.this)).start();
        }

        @JavascriptInterface
        public String getNotificationStatus() {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                boolean appNotifEnabled = nm == null || nm.areNotificationsEnabled();
                boolean postGranted = Build.VERSION.SDK_INT < 33
                        || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
                boolean granted = appNotifEnabled && postGranted;

                AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
                boolean exactAlarm = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                        || (am != null && am.canScheduleExactAlarms());

                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                boolean ignoringBattery = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                        || (pm != null && pm.isIgnoringBatteryOptimizations(getPackageName()));

                JSONObject res = new JSONObject();
                res.put("supported", true);
                res.put("permission", granted ? "granted" : "denied");
                res.put("exactAlarm", exactAlarm);
                res.put("batteryOptimized", !ignoringBattery);
                res.put("sdkInt", Build.VERSION.SDK_INT);
                return res.toString();
            } catch (Exception e) {
                return "{\"supported\":true,\"permission\":\"denied\",\"exactAlarm\":false,\"batteryOptimized\":false,\"sdkInt\":" + Build.VERSION.SDK_INT + "}";
            }
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_POST_NOTIFICATIONS);
                } else {
                    try {
                        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                        startActivity(intent);
                    } catch (Exception e) {
                        try {
                            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName()));
                            startActivity(fallback);
                        } catch (Exception ignored) {
                        }
                    }
                }
            });
        }

        @JavascriptInterface
        public void requestExactAlarmPermission() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                    }
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(fallback);
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void openBatteryOptimizationSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    startActivity(intent);
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(fallback);
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void sendTestNotification(int delaySec) {
            ReminderScheduler.scheduleTestNotification(MainActivity.this, delaySec);
        }

        @JavascriptInterface
        public void configureFirebasePush(String configJson) {
            new Thread(() -> FirebasePushPoller.configure(MainActivity.this, configJson)).start();
        }

        @JavascriptInterface
        public void showPushNotification(String title, String body) {
            int nid = 600000 + (int) (Math.abs(System.currentTimeMillis() % 300000L));
            ReminderScheduler.showNotification(MainActivity.this, nid, title, body);
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public int getAppVersionCode() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode;
            } catch (Exception e) {
                return 6;
            }
        }

        @JavascriptInterface
        public String getAppVersionName() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                return pi.versionName != null ? pi.versionName : "3.1.0";
            } catch (Exception e) {
                return "3.1.0";
            }
        }

        @JavascriptInterface
        public boolean canInstallPackages() {
            return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 26) {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                    }
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void downloadAndInstallApk(String apkUrl) {
            AppUpdateInstaller.downloadAndInstall(MainActivity.this, webView, apkUrl);
        }

        @JavascriptInterface
        public boolean hasDeviceLock() {
            try {
                KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                return km != null && km.isDeviceSecure();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void authenticateDevice() {
            runOnUiThread(() -> {
                try {
                    KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                    if (km == null || !km.isDeviceSecure()) return;
                    Intent intent = km.createConfirmDeviceCredentialIntent(
                            "Unlock Chhondo ছন্দ",
                            "Verify your identity to open the app"
                    );
                    if (intent != null) {
                        startActivityForResult(intent, REQ_DEVICE_AUTH);
                    }
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Device unlock unavailable.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void saveFile(String filename, String content, String mimeType) {
            runOnUiThread(() -> {
                pendingSaveContent = content != null ? content : "";
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "application/octet-stream");
                intent.putExtra(Intent.EXTRA_TITLE, filename != null && !filename.isEmpty() ? filename : "chhondo-backup.json");
                try {
                    startActivityForResult(intent, REQ_SAVE_FILE);
                } catch (Exception e) {
                    pendingSaveContent = null;
                    Toast.makeText(MainActivity.this, "Unable to open save dialog.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void setStatusBarTheme(boolean isDark) {
            runOnUiThread(() -> applySystemBarTheme(isDark));
        }

        @JavascriptInterface
        public void mirrorState(String json) {
            if (json == null) return;
            new Thread(() -> {
                try {
                    File out = new File(getFilesDir(), MIRROR_FILENAME);
                    try (FileOutputStream fos = new FileOutputStream(out, false)) {
                        fos.write(json.getBytes(StandardCharsets.UTF_8));
                        fos.flush();
                    }
                } catch (Exception ignored) {
                }
            }).start();
        }

        @JavascriptInterface
        public String readMirroredState() {
            try {
                File f = new File(getFilesDir(), MIRROR_FILENAME);
                if (!f.exists() || f.length() == 0) return "";
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                try (FileInputStream fis = new FileInputStream(f)) {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = fis.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                    }
                }
                return bos.toString("UTF-8");
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void startGoogleOAuth(String clientId, String scopes, String codeChallenge, String challengeMethod, String stateToken) {
            new Thread(() -> {
                closeOAuthSocket();
                ServerSocket server = null;
                try {
                    InetAddress loopback = InetAddress.getByName("127.0.0.1");
                    try {
                        server = new ServerSocket(8765, 1, loopback);
                    } catch (Exception busy) {
                        server = new ServerSocket(0, 1, loopback);
                    }
                    server.setSoTimeout(180000);
                    activeOAuthSocket = server;

                    int port = server.getLocalPort();
                    String redirectUri = "http://127.0.0.1:" + port + "/callback";

                    String authUrl = "https://accounts.google.com/o/oauth2/v2/auth"
                            + "?client_id=" + URLEncoder.encode(clientId, "UTF-8")
                            + "&redirect_uri=" + URLEncoder.encode(redirectUri, "UTF-8")
                            + "&response_type=code"
                            + "&scope=" + URLEncoder.encode(scopes, "UTF-8")
                            + "&access_type=offline"
                            + "&prompt=consent"
                            + "&code_challenge=" + URLEncoder.encode(codeChallenge, "UTF-8")
                            + "&code_challenge_method=" + URLEncoder.encode(challengeMethod, "UTF-8")
                            + "&state=" + URLEncoder.encode(stateToken, "UTF-8");

                    runOnUiThread(() -> {
                        try {
                            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(authUrl));
                            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(browserIntent);
                        } catch (Exception e) {
                            closeOAuthSocket();
                            try {
                                JSONObject err = new JSONObject();
                                err.put("error", "Could not open browser: " + e.getMessage());
                                postAuthResultToJs(err);
                            } catch (Exception ignored) {
                            }
                        }
                    });

                    try (Socket client = server.accept()) {
                        client.setSoTimeout(10000);
                        BufferedReader reader = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8));
                        String reqLine = reader.readLine();
                        String query = "";
                        if (reqLine != null) {
                            String[] parts = reqLine.split(" ");
                            if (parts.length >= 2) {
                                String target = parts[1];
                                int qIdx = target.indexOf('?');
                                if (qIdx >= 0) query = target.substring(qIdx + 1);
                            }
                        }

                        Map<String, String> params = parseQuery(query);
                        String code = params.get("code");
                        String state = params.get("state");
                        String error = params.get("error");

                        boolean success = (code != null && !code.isEmpty() && error == null);
                        String html = "<!DOCTYPE html><html><head><meta charset='utf-8'>"
                                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                                + (success ? "<meta http-equiv='refresh' content='0;url=chhondo://oauth-return'>" : "")
                                + "<title>Chhondo ছন্দ</title>"
                                + "<style>body{font-family:sans-serif;background:#f6f8f5;color:#0f1f16;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}"
                                + ".card{background:#fff;border:1px solid #dfe6de;border-radius:18px;padding:28px;max-width:340px;box-shadow:0 8px 24px rgba(14,77,43,.1)}"
                                + "a{display:inline-block;margin-top:16px;padding:11px 20px;background:#146337;color:#fff;text-decoration:none;border-radius:10px;font-weight:700}</style></head>"
                                + "<body><div class='card'><h2>" + (success ? "Connected to Chhondo ছন্দ!" : "Sign-in cancelled") + "</h2>"
                                + "<p>" + (success ? "Returning to the app now..." : "You can close this tab and return to Chhondo.") + "</p>"
                                + "<a href='chhondo://oauth-return'>Return to Chhondo</a></div></body></html>";

                        byte[] htmlBytes = html.getBytes(StandardCharsets.UTF_8);
                        OutputStream out = client.getOutputStream();
                        String header = "HTTP/1.1 200 OK\r\n"
                                + "Content-Type: text/html; charset=UTF-8\r\n"
                                + "Content-Length: " + htmlBytes.length + "\r\n"
                                + "Connection: close\r\n\r\n";
                        out.write(header.getBytes(StandardCharsets.UTF_8));
                        out.write(htmlBytes);
                        out.flush();

                        JSONObject res = new JSONObject();
                        if (error != null) {
                            res.put("error", error);
                        } else {
                            res.put("code", code != null ? code : "");
                            res.put("state", state != null ? state : "");
                            res.put("redirectUri", redirectUri);
                        }
                        postAuthResultToJs(res);
                    }
                } catch (Exception e) {
                    try {
                        JSONObject err = new JSONObject();
                        err.put("error", e.getMessage() != null ? e.getMessage() : "OAuth listener failed");
                        postAuthResultToJs(err);
                    } catch (Exception ignored) {
                    }
                } finally {
                    closeOAuthSocket();
                }
            }).start();
        }

        @JavascriptInterface
        public void httpRequest(String requestId, String method, String urlStr, String headersJson, String body) {
            new Thread(() -> {
                HttpURLConnection conn = null;
                JSONObject result = new JSONObject();
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(25000);
                    conn.setInstanceFollowRedirects(true);

                    String upperMethod = method != null ? method.toUpperCase() : "GET";
                    // Android HttpURLConnection rejects PATCH; use POST + X-HTTP-Method-Override (Google APIs support this)
                    if ("PATCH".equals(upperMethod)) {
                        conn.setRequestMethod("POST");
                        conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                    } else {
                        conn.setRequestMethod(upperMethod);
                    }

                    if (headersJson != null && !headersJson.isEmpty()) {
                        JSONObject hdrs = new JSONObject(headersJson);
                        Iterator<String> keys = hdrs.keys();
                        while (keys.hasNext()) {
                            String k = keys.next();
                            conn.setRequestProperty(k, hdrs.optString(k, ""));
                        }
                    }

                    if (!"GET".equals(upperMethod) && !"HEAD".equals(upperMethod) && body != null && !body.isEmpty()) {
                        conn.setDoOutput(true);
                        byte[] outBytes = body.getBytes(StandardCharsets.UTF_8);
                        conn.setFixedLengthStreamingMode(outBytes.length);
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(outBytes);
                            os.flush();
                        }
                    }

                    int code = conn.getResponseCode();
                    InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    String respBody = "";
                    if (is != null) {
                        ByteArrayOutputStream bos = new ByteArrayOutputStream();
                        byte[] buf = new byte[4096];
                        int n;
                        while ((n = is.read(buf)) != -1) {
                            bos.write(buf, 0, n);
                        }
                        is.close();
                        respBody = bos.toString("UTF-8");
                    }

                    result.put("status", code);
                    result.put("body", respBody);
                } catch (Exception e) {
                    try {
                        result.put("status", 0);
                        result.put("body", "");
                        result.put("error", e.getMessage() != null ? e.getMessage() : "Network error");
                    } catch (Exception ignored) {
                    }
                } finally {
                    if (conn != null) conn.disconnect();
                }
                postHttpResponseToJs(requestId, result);
            }).start();
        }
    }
}
