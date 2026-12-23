package com.cibervanon.appcasa.widget;

import android.content.Context;
import android.content.SharedPreferences;

/** Guarda la conexión con el NAS (cookie de sesión y datos del usuario) en el almacenamiento privado de la app. */
final class Prefs {
    private static final String FILE = "appcasa_widget";
    private static final String K_BASE_URL = "base_url";
    private static final String K_COOKIE = "cookie";
    private static final String K_USER_ID = "user_id";
    private static final String K_NAME = "name";
    private static final String K_ROLE = "role";
    private static final String K_COLOR = "color";
    private static final String K_AVATAR = "avatar";
    private static final String K_FAMILY = "family_name";
    private static final String K_CACHE = "home_cache";
    private static final String K_CACHE_AT = "home_cache_at";

    private Prefs() {}

    private static SharedPreferences sp(Context context) {
        return context.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    static void saveSession(Context context, String baseUrl, String cookie, int userId, String name,
                            String role, String color, String avatar, String familyName) {
        sp(context).edit()
                .putString(K_BASE_URL, baseUrl)
                .putString(K_COOKIE, cookie)
                .putInt(K_USER_ID, userId)
                .putString(K_NAME, name == null ? "" : name)
                .putString(K_ROLE, role == null ? "child" : role)
                .putString(K_COLOR, color == null ? "#0A84FF" : color)
                .putString(K_AVATAR, avatar == null ? "" : avatar)
                .putString(K_FAMILY, familyName == null ? "Nuestra casa" : familyName)
                .remove(K_CACHE)
                .remove(K_CACHE_AT)
                .apply();
    }

    static String baseUrl(Context context) {
        return sp(context).getString(K_BASE_URL, "");
    }

    static String cookie(Context context) {
        return sp(context).getString(K_COOKIE, "");
    }

    static boolean hasSession(Context context) {
        return !baseUrl(context).isEmpty() && !cookie(context).isEmpty();
    }

    static void clearSession(Context context) {
        sp(context).edit()
                .remove(K_COOKIE)
                .remove(K_CACHE)
                .remove(K_CACHE_AT)
                .apply();
    }

    static int userId(Context context) {
        return sp(context).getInt(K_USER_ID, 0);
    }

    static String name(Context context) {
        return sp(context).getString(K_NAME, "");
    }

    static String role(Context context) {
        return sp(context).getString(K_ROLE, "");
    }

    static boolean isAdmin(Context context) {
        return "admin".equals(role(context));
    }

    static String familyName(Context context) {
        return sp(context).getString(K_FAMILY, "Nuestra casa");
    }

    static String color(Context context) {
        return sp(context).getString(K_COLOR, "#0A84FF");
    }

    static String avatar(Context context) {
        return sp(context).getString(K_AVATAR, "");
    }

    static void saveCache(Context context, String json) {
        sp(context).edit()
                .putString(K_CACHE, json)
                .putLong(K_CACHE_AT, System.currentTimeMillis())
                .apply();
    }

    static String cacheJson(Context context) {
        return sp(context).getString(K_CACHE, "");
    }
}
