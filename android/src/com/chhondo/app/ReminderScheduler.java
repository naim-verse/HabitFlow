package com.chhondo.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;

public class ReminderScheduler {

    public static final String CHANNEL_ID = "chhondo_reminders";
    private static final String PREFS_NAME = "chhondo_reminders_prefs";
    private static final String KEY_SCHEDULE = "schedule_json";
    private static final String KEY_CODES = "active_codes";
    private static final int TEST_NOTIF_CODE = 999999;

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
            if (existing != null) return;

            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Habit & Task Reminders",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Timely zero-delay alerts for your Chhondo (ছন্দ) habits and daily tasks.");
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0, 220, 120, 220});
            channel.enableLights(true);
            channel.setLightColor(0xFF146337);
            channel.setShowBadge(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(channel);
        }
    }

    @SuppressWarnings("deprecation")
    public static void showNotification(Context ctx, int notifId, String title, String body) {
        ensureChannel(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent launchIntent = new Intent(ctx, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent tapIntent = PendingIntent.getActivity(ctx, notifId, launchIntent, piFlags);

        String safeTitle = (title != null && !title.isEmpty()) ? title : "Chhondo · ছন্দ";
        String safeBody = (body != null && !body.isEmpty()) ? body : "Time for your scheduled reminder!";

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, CHANNEL_ID)
                : new Notification.Builder(ctx);

        builder.setSmallIcon(R.drawable.ic_notif_chhondo)
                .setColor(0xFF146337)
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new Notification.BigTextStyle().bigText(safeBody))
                .setAutoCancel(true)
                .setContentIntent(tapIntent)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            builder.setPriority(Notification.PRIORITY_HIGH);
            builder.setDefaults(Notification.DEFAULT_ALL);
        }

        try {
            nm.notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS denied by user on Android 13+
        }
    }

    private static PendingIntent buildAlarmPendingIntent(Context ctx, int code, String title, String body, boolean isTest) {
        Intent intent = new Intent(ctx, ReminderReceiver.class);
        intent.putExtra("code", code);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        intent.putExtra("isTest", isTest);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, code, intent, flags);
    }

    public static void scheduleAlarm(Context ctx, long triggerAtMillis, int code, String title, String body, boolean isTest) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildAlarmPendingIntent(ctx, code, title, body, isTest);

        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        if (canExact) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                return;
            } catch (SecurityException ignored) {
                // Fall back to inexact allow-while-idle below
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
    }

    private static void cancelPendingByCodes(Context ctx, JSONArray codes) {
        if (codes == null || codes.length() == 0) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int i = 0; i < codes.length(); i++) {
            int code = codes.optInt(i, -1);
            if (code < 0) continue;
            PendingIntent pi = buildAlarmPendingIntent(ctx, code, "", "", false);
            am.cancel(pi);
            pi.cancel();
        }
    }

    private static Calendar parseYmd(String ymd) {
        if (ymd == null || !ymd.matches("\\d{4}-\\d{2}-\\d{2}")) return null;
        try {
            String[] parts = ymd.split("-");
            Calendar c = Calendar.getInstance();
            c.clear();
            c.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]), 0, 0, 0);
            return c;
        } catch (Exception e) {
            return null;
        }
    }

    private static long dayDiff(Calendar a, Calendar b) {
        long ua = java.util.TimeZone.getDefault().getOffset(a.getTimeInMillis());
        long ub = java.util.TimeZone.getDefault().getOffset(b.getTimeInMillis());
        long da = (a.getTimeInMillis() + ua) / 86400000L;
        long db = (b.getTimeInMillis() + ub) / 86400000L;
        return db - da;
    }

    private static long computeNextTriggerMillis(JSONObject item, long nowMs) {
        String timeStr = item.optString("time", "");
        if (!timeStr.matches("\\d{2}:\\d{2}")) return -1;
        String[] hm = timeStr.split(":");
        int hour = Integer.parseInt(hm[0]);
        int minute = Integer.parseInt(hm[1]);

        String repeatMode = item.optString("repeatMode", "daily");
        boolean completedToday = item.optBoolean("completedToday", false);

        if ("once".equals(repeatMode)) {
            String dueDate = item.optString("dueDate", "");
            Calendar target = parseYmd(dueDate);
            Calendar today = Calendar.getInstance();
            today.setTimeInMillis(nowMs);
            today.set(Calendar.HOUR_OF_DAY, 0);
            today.set(Calendar.MINUTE, 0);
            today.set(Calendar.SECOND, 0);
            today.set(Calendar.MILLISECOND, 0);

            if (target == null || target.before(today)) {
                target = (Calendar) today.clone();
            }
            target.set(Calendar.HOUR_OF_DAY, hour);
            target.set(Calendar.MINUTE, minute);
            target.set(Calendar.SECOND, 0);
            target.set(Calendar.MILLISECOND, 0);

            if (target.getTimeInMillis() <= nowMs + 2000L) {
                // If due today/overdue and time already passed, schedule for tomorrow
                if (dayDiff(today, target) <= 0) {
                    target.add(Calendar.DAY_OF_YEAR, 1);
                } else {
                    return -1;
                }
            }
            return target.getTimeInMillis();
        }

        // Recurring habits: daily | specific_days | interval
        Set<Integer> allowedDays = new HashSet<>();
        JSONArray dowArr = item.optJSONArray("daysOfWeek");
        if (dowArr != null) {
            for (int i = 0; i < dowArr.length(); i++) {
                allowedDays.add(dowArr.optInt(i, -1));
            }
        }
        Set<Integer> restDays = new HashSet<>();
        JSONArray restArr = item.optJSONArray("restDays");
        if (restArr != null) {
            for (int i = 0; i < restArr.length(); i++) {
                restDays.add(restArr.optInt(i, -1));
            }
        }
        int intervalDays = Math.max(1, item.optInt("intervalDays", 1));
        Calendar anchor = parseYmd(item.optString("anchorDate", ""));

        int startOffset = completedToday ? 1 : 0;
        for (int offset = startOffset; offset <= 62; offset++) {
            Calendar cand = Calendar.getInstance();
            cand.setTimeInMillis(nowMs);
            cand.set(Calendar.HOUR_OF_DAY, 0);
            cand.set(Calendar.MINUTE, 0);
            cand.set(Calendar.SECOND, 0);
            cand.set(Calendar.MILLISECOND, 0);
            cand.add(Calendar.DAY_OF_YEAR, offset);

            int jsDow = cand.get(Calendar.DAY_OF_WEEK) - 1; // 0=Sun..6=Sat
            if (restDays.contains(jsDow)) continue;

            if ("specific_days".equals(repeatMode) && !allowedDays.isEmpty() && !allowedDays.contains(jsDow)) {
                continue;
            }
            if ("interval".equals(repeatMode) && anchor != null) {
                long diff = dayDiff(anchor, cand);
                if (diff < 0 || diff % intervalDays != 0) continue;
            }

            cand.set(Calendar.HOUR_OF_DAY, hour);
            cand.set(Calendar.MINUTE, minute);
            cand.set(Calendar.SECOND, 0);
            cand.set(Calendar.MILLISECOND, 0);

            if (cand.getTimeInMillis() > nowMs + 2000L) {
                return cand.getTimeInMillis();
            }
        }
        return -1;
    }

    public static synchronized void saveAndScheduleAll(Context ctx, String itemsJson) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String oldCodesStr = prefs.getString(KEY_CODES, "[]");
        try {
            cancelPendingByCodes(ctx, new JSONArray(oldCodesStr));
        } catch (Exception ignored) {
        }
        prefs.edit().putString(KEY_SCHEDULE, itemsJson != null ? itemsJson : "[]").apply();
        rescheduleAll(ctx);
    }

    public static synchronized void rescheduleAll(Context ctx) {
        ensureChannel(ctx);
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            cancelPendingByCodes(ctx, new JSONArray(prefs.getString(KEY_CODES, "[]")));
        } catch (Exception ignored) {
        }

        String itemsJson = prefs.getString(KEY_SCHEDULE, "[]");
        JSONArray activeCodes = new JSONArray();
        long nowMs = System.currentTimeMillis();

        try {
            JSONArray items = new JSONArray(itemsJson);
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                int code = item.optInt("code", -1);
                if (code < 0) continue;
                long triggerMs = computeNextTriggerMillis(item, nowMs);
                if (triggerMs <= nowMs) continue;

                String title = item.optString("title", "Chhondo · ছন্দ");
                String body = item.optString("body", "Time for your reminder!");
                scheduleAlarm(ctx, triggerMs, code, title, body, false);
                activeCodes.put(code);
            }
        } catch (Exception ignored) {
        }

        prefs.edit().putString(KEY_CODES, activeCodes.toString()).apply();
    }

    public static synchronized void cancelAll(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            cancelPendingByCodes(ctx, new JSONArray(prefs.getString(KEY_CODES, "[]")));
        } catch (Exception ignored) {
        }
        prefs.edit().putString(KEY_SCHEDULE, "[]").putString(KEY_CODES, "[]").apply();
    }

    public static void scheduleTestNotification(Context ctx, int delaySec) {
        if (delaySec <= 0) {
            showNotification(
                    ctx,
                    TEST_NOTIF_CODE,
                    "Chhondo · ছন্দ",
                    "Notifications are working! Your daily reminders will arrive on time."
            );
        } else {
            long triggerMs = System.currentTimeMillis() + (delaySec * 1000L);
            scheduleAlarm(
                    ctx,
                    triggerMs,
                    TEST_NOTIF_CODE,
                    "Chhondo · ছন্দ (Background Test)",
                    "Zero-delay background push notification delivered!",
                    true
            );
        }
    }
}
