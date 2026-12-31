package com.chhondo.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class PushPollReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        FirebasePushPoller.pollOnceAsync(context);
    }
}
