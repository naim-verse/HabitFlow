package com.chhondo.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class AppUpdateInstaller {

    private static void postProgress(Activity activity, WebView webView, int pct, String status) {
        final String jsStatus = JSONObject.quote(status != null ? status : "");
        activity.runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.HabitFlow && HabitFlow.AppUpdater && HabitFlow.AppUpdater._onNativeProgress(" + pct + "," + jsStatus + ");",
                        null
                );
            }
        });
    }

    private static void postError(Activity activity, WebView webView, String msg) {
        final String jsMsg = JSONObject.quote(msg != null ? msg : "Update download failed.");
        activity.runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.HabitFlow && HabitFlow.AppUpdater && HabitFlow.AppUpdater._onNativeError(" + jsMsg + ");",
                        null
                );
            }
        });
    }

    private static HttpURLConnection openFollowingRedirects(String urlStr) throws Exception {
        String current = urlStr;
        for (int i = 0; i < 6; i++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(45000);
            conn.setRequestProperty("User-Agent", "Chhondo-Android-Updater");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) throw new Exception("Invalid redirect URL.");
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new Exception("Download failed (HTTP " + code + ").");
            }
            return conn;
        }
        throw new Exception("Too many redirects while downloading update.");
    }

    public static void downloadAndInstall(Activity activity, WebView webView, String apkUrl) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            PackageInstaller.Session session = null;
            try {
                if (apkUrl == null || (!apkUrl.startsWith("https://") && !apkUrl.startsWith("http://"))) {
                    throw new Exception("Invalid APK download URL.");
                }
                postProgress(activity, webView, 2, "Connecting...");
                conn = openFollowingRedirects(apkUrl);
                long totalBytes = conn.getContentLengthLong();

                PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                        PackageInstaller.SessionParams.MODE_FULL_INSTALL
                );
                if (totalBytes > 0) params.setSize(totalBytes);

                int sessionId = installer.createSession(params);
                session = installer.openSession(sessionId);

                try (InputStream is = conn.getInputStream();
                     OutputStream out = session.openWrite("chhondo_update.apk", 0, totalBytes > 0 ? totalBytes : -1)) {
                    byte[] buf = new byte[16384];
                    long downloaded = 0;
                    int lastPct = 2;
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        downloaded += n;
                        if (totalBytes > 0) {
                            int pct = (int) Math.min(99, Math.max(2, (downloaded * 100L) / totalBytes));
                            if (pct != lastPct) {
                                lastPct = pct;
                                postProgress(activity, webView, pct, "Downloading " + pct + "%...");
                            }
                        } else if (downloaded % 131072 < buf.length) {
                            int kb = (int) (downloaded / 1024);
                            postProgress(activity, webView, 50, "Downloading " + kb + " KB...");
                        }
                    }
                    session.fsync(out);
                }

                postProgress(activity, webView, 100, "Opening installer...");

                Intent receiverIntent = new Intent(activity, UpdateInstallReceiver.class);
                int piFlags = PendingIntent.FLAG_UPDATE_CURRENT |
                        (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(activity, sessionId, receiverIntent, piFlags);
                session.commit(pi.getIntentSender());
            } catch (Exception e) {
                if (session != null) {
                    try { session.abandon(); } catch (Exception ignored) {}
                }
                postError(activity, webView, e.getMessage() != null ? e.getMessage() : "Update failed.");
            } finally {
                if (session != null) {
                    try { session.close(); } catch (Exception ignored) {}
                }
                if (conn != null) conn.disconnect();
            }
        }).start();
    }
}
