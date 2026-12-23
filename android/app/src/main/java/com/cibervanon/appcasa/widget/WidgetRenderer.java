package com.cibervanon.appcasa.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONException;

import java.io.IOException;
import java.util.List;
import java.util.Locale;

/** Descarga los datos y pinta cada widget según su tamaño y el rol de la cuenta. */
final class WidgetRenderer {
    private static final int REQ_OPEN = 1000;
    private static final int REQ_CONFIG = 2000;
    private static final int REQ_REFRESH = 3000;
    private static final String RED = "#E02128";
    private static final String MUTED = "#9A9A9A";

    private WidgetRenderer() {}

    private static final class Size {
        final int width;
        final int height;

        Size(int width, int height) {
            this.width = width;
            this.height = height;
        }

        boolean isLarge() {
            return width >= 230;
        }
    }

    static void refresh(Context context, int[] ids) {
        if (ids == null || ids.length == 0) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);

        if (!Prefs.hasSession(context)) {
            for (int id : ids) {
                Size size = sizeOf(context, manager, id);
                manager.updateAppWidget(id, messageViews(context, id, size.isLarge(),
                        "APPCASA", "Abre AppCasa Widget y conecta tu NAS.", true));
            }
            return;
        }

        WidgetData data = null;
        boolean stale = false;
        boolean authError = false;
        String error = null;

        try {
            String json = ApiClient.fetchHome(Prefs.baseUrl(context), Prefs.cookie(context));
            data = WidgetData.parse(json);
            Prefs.saveCache(context, json);
        } catch (ApiClient.ApiException e) {
            if (e.status == 401) {
                authError = true;
                error = "Sesión caducada. Toca y vuelve a entrar.";
                Prefs.clearSession(context);
            } else {
                error = e.getMessage();
            }
        } catch (IOException e) {
            // Sin conexión: se intenta usar la última copia guardada.
        } catch (JSONException e) {
            error = "Respuesta no válida del NAS.";
        } catch (Exception e) {
            error = "No se pudo conectar con el NAS.";
        }

        if (authError) {
            for (int id : ids) {
                Size size = sizeOf(context, manager, id);
                manager.updateAppWidget(id, messageViews(context, id, size.isLarge(), "APPCASA", error, true));
            }
            return;
        }

        if (data == null) {
            String cached = Prefs.cacheJson(context);
            if (!cached.isEmpty()) {
                try {
                    data = WidgetData.parse(cached);
                    stale = true;
                } catch (Exception ignored) {}
            }
        }

        if (data == null) {
            String msg = error != null ? error : "Sin conexión con el NAS. Toca para revisar.";
            for (int id : ids) {
                Size size = sizeOf(context, manager, id);
                manager.updateAppWidget(id, messageViews(context, id, size.isLarge(), "APPCASA", msg, false));
            }
            return;
        }

        for (int id : ids) {
            Size size = sizeOf(context, manager, id);
            RemoteViews views = size.isLarge()
                    ? buildLarge(context, id, data, stale, size)
                    : buildSmall(context, id, data, stale);
            manager.updateAppWidget(id, views);
        }
    }

    private static Size sizeOf(Context context, AppWidgetManager manager, int widgetId) {
        Bundle o = manager.getAppWidgetOptions(widgetId);
        boolean landscape = context.getResources().getConfiguration().orientation
                == Configuration.ORIENTATION_LANDSCAPE;
        int w = 0;
        int h = 0;
        if (o != null) {
            // En vertical, el ancho actual es MIN_WIDTH y el alto actual es MAX_HEIGHT.
            // En horizontal, es al revés. Así el widget sabe su tamaño real en cada momento.
            w = o.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
                    : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            h = o.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                    : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            if (w <= 0) w = o.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH
                    : AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0);
            if (h <= 0) h = o.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT
                    : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        }
        return new Size(w, h);
    }

    private static RemoteViews buildSmall(Context context, int widgetId, WidgetData data, boolean stale) {
        String pkg = context.getPackageName();
        RemoteViews views = new RemoteViews(pkg, R.layout.widget_small);

        if (Prefs.isAdmin(context)) {
            long today = 0;
            long month = 0;
            for (WidgetData.Child c : data.children) {
                today += c.totalCents;
                month += c.monthCents;
            }
            int n = data.children.size();
            setAccentColor(views, RED);
            views.setTextViewText(R.id.widget_title, "FAMILIA · HOY");
            views.setTextViewText(R.id.widget_amount, eur((int) today));
            String sub = "Mes " + eurShort((int) month) + " · " + n + (n == 1 ? " hijo" : " hijos");
            if (stale) sub += " · sin conexión";
            views.setTextViewText(R.id.widget_sub, sub);
        } else {
            WidgetData.Child child = data.childById(Prefs.userId(context));
            if (child == null) {
                return messageViews(context, widgetId, false, "APPCASA",
                        "Tu cuenta no está activa. Toca para revisarla.", true);
            }
            setAccentColor(views, child.color);
            views.setTextViewText(R.id.widget_title, upper(firstName(child.name)) + " · HOY");
            views.setTextViewText(R.id.widget_amount, eur(child.totalCents));
            String sub = "Mes " + eurShort(child.monthCents) + " · " + doneTaskCount(data, child)
                    + "/" + data.tasks.size() + " tareas";
            if (stale) sub += " · sin conexión";
            views.setTextViewText(R.id.widget_sub, sub);
        }

        bindClicks(context, views, widgetId, false, false);
        return views;
    }

    private static RemoteViews buildLarge(Context context, int widgetId, WidgetData data, boolean stale, Size size) {
        String pkg = context.getPackageName();
        RemoteViews views = new RemoteViews(pkg, R.layout.widget_large);
        boolean admin = Prefs.isAdmin(context);
        int rows = Math.max(0, (size.height - 118) / 25);
        rows = Math.min(rows, admin ? 8 : 6);

        if (admin) {
            long today = 0;
            long month = 0;
            for (WidgetData.Child c : data.children) {
                today += c.totalCents;
                month += c.monthCents;
            }
            String family = Prefs.familyName(context);
            String title = family == null || family.trim().isEmpty() ? "NUESTRA CASA" : upper(family.trim());
            setAccentColor(views, RED);
            views.setTextViewText(R.id.widget_title, title);
            views.setTextViewText(R.id.widget_amount, eur((int) today));
            String sub = "Hoy · " + data.children.size() + (data.children.size() == 1 ? " hijo" : " hijos");
            if (stale) sub += " · sin conexión";
            views.setTextViewText(R.id.widget_sub, sub);
            views.setTextViewText(R.id.widget_side_label, "MES");
            views.setTextViewText(R.id.widget_side_value, eurShort((int) month));

            views.removeAllViews(R.id.widget_list);
            if (rows > 0) {
                if (data.children.isEmpty()) {
                    views.addView(R.id.widget_list, infoRow(pkg, "Aún no hay hijos", "Añádelos en la app"));
                } else {
                    List<WidgetData.Child> list = data.children;
                    int show = showCount(list.size(), rows);
                    for (int i = 0; i < show; i++) {
                        WidgetData.Child c = list.get(i);
                        RemoteViews row = new RemoteViews(pkg, R.layout.widget_row_child);
                        row.setTextViewText(R.id.child_avatar, c.avatar == null || c.avatar.isEmpty() ? "🙂" : c.avatar);
                        row.setTextViewText(R.id.child_name, firstName(c.name));
                        row.setTextViewText(R.id.child_today, eur(c.totalCents));
                        row.setTextColor(R.id.child_today, c.totalCount > 0 ? Color.WHITE : parseColor(MUTED, Color.LTGRAY));
                        row.setTextViewText(R.id.child_month, "mes " + eurShort(c.monthCents));
                        views.addView(R.id.widget_list, row);
                    }
                    if (list.size() > show) {
                        int rest = list.size() - show;
                        views.addView(R.id.widget_list, infoRow(pkg, "+" + rest + (rest == 1 ? " hijo más" : " hijos más"), ""));
                    }
                }
                views.setViewVisibility(R.id.widget_list, View.VISIBLE);
                views.setViewVisibility(R.id.widget_divider, View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_list, View.GONE);
                views.setViewVisibility(R.id.widget_divider, View.GONE);
            }
        } else {
            WidgetData.Child child = data.childById(Prefs.userId(context));
            if (child == null) {
                return messageViews(context, widgetId, true, "APPCASA",
                        "Tu cuenta no está activa. Toca para revisarla.", true);
            }
            int accent = childAccent(child);
            setAccentColor(views, child.color);
            String avatar = child.avatar == null || child.avatar.isEmpty() ? "" : child.avatar + " ";
            views.setTextViewText(R.id.widget_title, avatar + upper(firstName(child.name)));
            views.setTextViewText(R.id.widget_amount, eur(child.totalCents));
            String sub = doneTaskCount(data, child) + " de " + data.tasks.size() + " tareas";
            if (child.balanceCents != 0) sub += " · pendiente " + eurShort(child.balanceCents);
            if (stale) sub += " · sin conexión";
            views.setTextViewText(R.id.widget_sub, sub);
            views.setTextViewText(R.id.widget_side_label, "MES");
            views.setTextViewText(R.id.widget_side_value, eurShort(child.monthCents));

            views.removeAllViews(R.id.widget_list);
            if (rows > 0) {
                if (data.tasks.isEmpty()) {
                    RemoteViews row = new RemoteViews(pkg, R.layout.widget_row_task);
                    row.setTextViewText(R.id.task_icon, "·");
                    row.setTextViewText(R.id.task_name, "No hay tareas activas");
                    row.setTextViewText(R.id.task_count, "");
                    row.setTextViewText(R.id.task_amount, "");
                    views.addView(R.id.widget_list, row);
                } else {
                    List<WidgetData.Task> list = data.tasks;
                    int show = showCount(list.size(), rows);
                    for (int i = 0; i < show; i++) {
                        WidgetData.Task t = list.get(i);
                        int count = child.counts.getOrDefault(t.id, 0);
                        RemoteViews row = new RemoteViews(pkg, R.layout.widget_row_task);
                        row.setTextViewText(R.id.task_icon, t.icon);
                        row.setTextViewText(R.id.task_name, t.name);
                        if (count > 0) {
                            row.setTextViewText(R.id.task_count, "×" + count);
                            row.setTextColor(R.id.task_count, accent);
                            row.setTextViewText(R.id.task_amount, eur(count * t.rateCents));
                            row.setTextColor(R.id.task_amount, Color.WHITE);
                        } else {
                            row.setTextViewText(R.id.task_count, "");
                            row.setTextViewText(R.id.task_amount, eur(t.rateCents));
                            row.setTextColor(R.id.task_amount, parseColor(MUTED, Color.LTGRAY));
                        }
                        views.addView(R.id.widget_list, row);
                    }
                    if (list.size() > show) {
                        RemoteViews more = new RemoteViews(pkg, R.layout.widget_row_task);
                        more.setTextViewText(R.id.task_icon, "＋");
                        more.setTextViewText(R.id.task_name, "+" + (list.size() - show) + " tareas más");
                        more.setTextViewText(R.id.task_count, "");
                        more.setTextViewText(R.id.task_amount, "");
                        views.addView(R.id.widget_list, more);
                    }
                }
                views.setViewVisibility(R.id.widget_list, View.VISIBLE);
                views.setViewVisibility(R.id.widget_divider, View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_list, View.GONE);
                views.setViewVisibility(R.id.widget_divider, View.GONE);
            }
        }

        bindClicks(context, views, widgetId, true, false);
        return views;
    }

    private static int showCount(int total, int rows) {
        if (total <= rows) return total;
        return rows >= 2 ? rows - 1 : 1;
    }

    private static RemoteViews infoRow(String pkg, String text, String sub) {
        RemoteViews row = new RemoteViews(pkg, R.layout.widget_row_child);
        row.setTextViewText(R.id.child_avatar, "·");
        row.setTextViewText(R.id.child_name, sub.isEmpty() ? text : text + " · " + sub);
        row.setTextViewText(R.id.child_today, "");
        row.setTextViewText(R.id.child_month, "");
        return row;
    }

    private static RemoteViews messageViews(Context context, int widgetId, boolean large,
                                            String title, String message, boolean openConfig) {
        String pkg = context.getPackageName();
        RemoteViews views = new RemoteViews(pkg, large ? R.layout.widget_large : R.layout.widget_small);
        setAccentColor(views, RED);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_amount, "—");
        views.setTextViewText(R.id.widget_sub, message);
        if (large) {
            views.removeAllViews(R.id.widget_list);
            views.setViewVisibility(R.id.widget_list, View.GONE);
            views.setViewVisibility(R.id.widget_side_box, View.GONE);
            views.setViewVisibility(R.id.widget_divider, View.GONE);
        }
        bindClicks(context, views, widgetId, large, openConfig);
        return views;
    }

    private static void bindClicks(Context context, RemoteViews views, int widgetId,
                                   boolean large, boolean openConfigOnTap) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent tap;
        if (openConfigOnTap) {
            tap = new Intent(context, ConfigActivity.class);
            tap.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        } else {
            tap = new Intent(Intent.ACTION_VIEW, Uri.parse(Prefs.baseUrl(context)));
            tap.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        views.setOnClickPendingIntent(R.id.widget_root,
                PendingIntent.getActivity(context, REQ_OPEN + widgetId, tap, flags));

        if (large) {
            Intent config = new Intent(context, ConfigActivity.class);
            config.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            views.setOnClickPendingIntent(R.id.widget_settings,
                    PendingIntent.getActivity(context, REQ_CONFIG + widgetId, config, flags));

            Intent refresh = new Intent(context, CasaWidgetProvider.class);
            refresh.setAction(CasaWidgetProvider.ACTION_REFRESH);
            refresh.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, new int[]{widgetId});
            views.setOnClickPendingIntent(R.id.widget_refresh,
                    PendingIntent.getBroadcast(context, REQ_REFRESH + widgetId, refresh, flags));
        }
    }

    private static void setAccentColor(RemoteViews views, String colorHex) {
        views.setTextViewText(R.id.widget_dot, "●");
        views.setTextColor(R.id.widget_dot, parseColor(colorHex, parseColor(RED, Color.RED)));
    }

    private static int childAccent(WidgetData.Child child) {
        return parseColor(child.color, parseColor(RED, Color.RED));
    }

    private static int parseColor(String hex, int fallback) {
        if (hex == null) return fallback;
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static int doneTaskCount(WidgetData data, WidgetData.Child child) {
        int done = 0;
        for (WidgetData.Task t : data.tasks) {
            if (child.counts.getOrDefault(t.id, 0) > 0) done++;
        }
        return done;
    }

    private static String firstName(String name) {
        if (name == null) return "";
        String trimmed = name.trim();
        int space = trimmed.indexOf(' ');
        return space > 0 ? trimmed.substring(0, space) : trimmed;
    }

    private static String upper(String text) {
        return text == null ? "" : text.toUpperCase(Locale.forLanguageTag("es-ES"));
    }

    private static String eur(int cents) {
        boolean negative = cents < 0;
        long abs = Math.abs((long) cents);
        return (negative ? "-" : "") + (abs / 100) + ","
                + String.format(Locale.ROOT, "%02d", abs % 100) + " €";
    }

    private static String eurShort(int cents) {
        boolean negative = cents < 0;
        long abs = Math.abs((long) cents);
        String number = abs % 100 == 0
                ? String.valueOf(abs / 100)
                : (abs / 100) + "," + String.format(Locale.ROOT, "%02d", abs % 100);
        return (negative ? "-" : "") + number + " €";
    }
}
