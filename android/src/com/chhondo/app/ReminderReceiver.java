package com.chhondo.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int code = intent.getIntExtra("code", 1001);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        boolean isTest = intent.getBooleanExtra("isTest", false);

        ReminderScheduler.showNotification(context, code, title, body);

        if (!isTest) {
            // Immediately queue the next scheduled day/interval occurrence even if the app stays closed
            ReminderScheduler.rescheduleAll(context);
        }
    }
}
