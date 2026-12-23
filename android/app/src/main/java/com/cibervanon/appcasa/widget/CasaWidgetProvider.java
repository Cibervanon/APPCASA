package com.cibervanon.appcasa.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

/** Proveedor del widget: recibe las actualizaciones y las hace en segundo plano. */
public class CasaWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.cibervanon.appcasa.widget.ACTION_REFRESH";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) {
            super.onReceive(context, intent);
            return;
        }
        String action = intent.getAction();
        boolean refresh = AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)
                || AppWidgetManager.ACTION_APPWIDGET_OPTIONS_CHANGED.equals(action)
                || ACTION_REFRESH.equals(action);
        if (!refresh) {
            super.onReceive(context, intent);
            return;
        }

        int[] ids = intent.getIntArrayExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS);
        if (ids == null || ids.length == 0) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) ids = new int[]{id};
        }
        if (ids == null || ids.length == 0) ids = allWidgetIds(context);
        if (ids.length == 0) return;

        final int[] targetIds = ids;
        final PendingResult pending = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                WidgetRenderer.refresh(app, targetIds);
            } finally {
                try {
                    pending.finish();
                } catch (Exception ignored) {}
            }
        }, "appcasa-widget-refresh").start();
    }

    static int[] allWidgetIds(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return manager.getAppWidgetIds(new ComponentName(context, CasaWidgetProvider.class));
    }

    static void requestRefresh(Context context) {
        Intent intent = new Intent(context, CasaWidgetProvider.class);
        intent.setAction(ACTION_REFRESH);
        context.sendBroadcast(intent);
    }
}
