package com.chhondo.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public class FirebasePushPoller {

    private static final String PREFS = "chhondo_fb_push_prefs";
    private static final String KEY_CFG = "cfg_json";
    private static final String KEY_LAST_SEEN = "last_seen_ms";
    private static final int POLL_CODE = 888001;
    private static final long POLL_INTERVAL_MS = 15L * 60L * 1000L; // 15 minutes

    private static PendingIntent buildPollPendingIntent(Context ctx) {
        Intent intent = new Intent(ctx, PushPollReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, POLL_CODE, intent, flags);
    }

    public static void configure(Context ctx, String configJson) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_CFG, configJson != null ? configJson : "{}").apply();

        try {
            JSONObject obj = new JSONObject(configJson != null ? configJson : "{}");
            long passedLastSeen = obj.optLong("lastSeenMs", 0L);
            long storedLastSeen = prefs.getLong(KEY_LAST_SEEN, 0L);
            if (passedLastSeen > storedLastSeen) {
                prefs.edit().putLong(KEY_LAST_SEEN, passedLastSeen).apply();
            }
            String projectId = obj.optString("projectId", "");
            String apiKey = obj.optString("apiKey", "");
            String refreshToken = obj.optString("refreshToken", "");
            String idToken = obj.optString("idToken", "");

            if (!projectId.isEmpty() && !apiKey.isEmpty() && (!refreshToken.isEmpty() || !idToken.isEmpty())) {
                scheduleRepeating(ctx);
            } else {
                cancelRepeating(ctx);
            }
        } catch (Exception e) {
            cancelRepeating(ctx);
        }
    }

    public static void rescheduleIfConfigured(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_CFG, "{}");
        configure(ctx, raw);
    }

    private static void scheduleRepeating(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildPollPendingIntent(ctx);
        long firstAt = System.currentTimeMillis() + POLL_INTERVAL_MS;
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP, firstAt, POLL_INTERVAL_MS, pi);
    }

    private static void cancelRepeating(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildPollPendingIntent(ctx);
        am.cancel(pi);
        pi.cancel();
    }

    public static void pollOnceAsync(Context ctx) {
        new Thread(() -> pollOnce(ctx)).start();
    }

    private static String readAll(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
        is.close();
        return bos.toString("UTF-8");
    }

    private static String refreshIdToken(String apiKey, String refreshToken) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://securetoken.googleapis.com/v1/token?key=" + URLEncoder.encode(apiKey, "UTF-8"));
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            conn.setDoOutput(true);
            String body = "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refreshToken, "UTF-8");
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
            if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                JSONObject json = new JSONObject(readAll(conn.getInputStream()));
                return json.optString("id_token", "");
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return "";
    }

    private static String readFieldStr(JSONObject fields, String key, String fallback) {
        JSONObject f = fields != null ? fields.optJSONObject(key) : null;
        return f != null ? f.optString("stringValue", fallback) : fallback;
    }

    private static long readFieldLong(JSONObject fields, String key) {
        JSONObject f = fields != null ? fields.optJSONObject(key) : null;
        if (f == null) return 0L;
        if (f.has("integerValue")) {
            try { return Long.parseLong(f.optString("integerValue", "0")); } catch (Exception ignored) {}
        }
        return f.optLong("integerValue", 0L);
    }

    private static void pollOnce(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONObject cfg = new JSONObject(prefs.getString(KEY_CFG, "{}"));
            String projectId = cfg.optString("projectId", "");
            String apiKey = cfg.optString("apiKey", "");
            String refreshToken = cfg.optString("refreshToken", "");
            String idToken = cfg.optString("idToken", "");
            String myEmail = cfg.optString("email", "").toLowerCase();
            String myUid = cfg.optString("uid", "");

            if (projectId.isEmpty() || apiKey.isEmpty() || (refreshToken.isEmpty() && idToken.isEmpty())) {
                return;
            }

            if (!refreshToken.isEmpty()) {
                String refreshed = refreshIdToken(apiKey, refreshToken);
                if (!refreshed.isEmpty()) idToken = refreshed;
            }
            if (idToken.isEmpty()) return;

            URL url = new URL("https://firestore.googleapis.com/v1/projects/"
                    + URLEncoder.encode(projectId, "UTF-8")
                    + "/databases/(default)/documents/push_messages?pageSize=20");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("Authorization", "Bearer " + idToken);

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                conn.disconnect();
                return;
            }

            JSONObject resp = new JSONObject(readAll(conn.getInputStream()));
            conn.disconnect();
            JSONArray docs = resp.optJSONArray("documents");
            if (docs == null) return;

            long lastSeen = prefs.getLong(KEY_LAST_SEEN, 0L);
            long maxSeen = lastSeen;

            for (int i = 0; i < docs.length(); i++) {
                JSONObject d = docs.optJSONObject(i);
                if (d == null) continue;
                JSONObject fields = d.optJSONObject("fields");
                long createdAt = readFieldLong(fields, "createdAt");
                if (createdAt <= lastSeen) continue;
                if (createdAt > maxSeen) maxSeen = createdAt;

                String target = readFieldStr(fields, "target", "all").toLowerCase();
                boolean matches = "all".equals(target) || target.equals(myEmail) || target.equals(myUid);
                if (!matches) continue;

                String title = readFieldStr(fields, "title", "Chhondo · ছন্দ");
                String body = readFieldStr(fields, "body", "");
                int notifId = 500000 + (int) (Math.abs(createdAt % 400000L));
                ReminderScheduler.showNotification(ctx, notifId, title, body);
            }

            if (maxSeen > lastSeen) {
                prefs.edit().putLong(KEY_LAST_SEEN, maxSeen).apply();
            }
        } catch (Exception ignored) {
        }
    }
}
