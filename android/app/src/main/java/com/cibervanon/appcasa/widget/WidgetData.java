package com.cibervanon.appcasa.widget;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

/** Datos de /api/home que necesita el widget. */
final class WidgetData {
    static final class Task {
        int id;
        String name;
        String icon;
        int rateCents;
    }

    static final class Child {
        int id;
        String name;
        String color;
        String avatar;
        final Map<Integer, Integer> counts = new HashMap<>();
        int totalCents;
        int totalCount;
        int monthCents;
        int balanceCents;
        int streakCurrent;
    }

    final List<Task> tasks;
    final List<Child> children;
    final boolean monthClosed;

    private WidgetData(List<Task> tasks, List<Child> children, boolean monthClosed) {
        this.tasks = tasks;
        this.children = children;
        this.monthClosed = monthClosed;
    }

    static WidgetData parse(String json) throws JSONException {
        JSONObject root = new JSONObject(json);

        List<Task> tasks = new ArrayList<>();
        JSONArray tasksJson = root.optJSONArray("tasks");
        if (tasksJson != null) {
            for (int i = 0; i < tasksJson.length(); i++) {
                JSONObject o = tasksJson.optJSONObject(i);
                if (o == null) continue;
                Task t = new Task();
                t.id = o.optInt("id");
                t.name = o.optString("name", "Tarea");
                t.icon = o.optString("icon", "✅");
                t.rateCents = o.optInt("rateCents", 0);
                tasks.add(t);
            }
        }

        List<Child> children = new ArrayList<>();
        JSONArray childrenJson = root.optJSONArray("children");
        if (childrenJson != null) {
            for (int i = 0; i < childrenJson.length(); i++) {
                JSONObject o = childrenJson.optJSONObject(i);
                if (o == null) continue;
                Child c = new Child();
                c.id = o.optInt("id");
                c.name = o.optString("name", "");
                c.color = o.optString("color", "#0A84FF");
                c.avatar = o.optString("avatar", "");
                c.totalCents = o.optInt("totalCents", 0);
                c.totalCount = o.optInt("totalCount", 0);
                c.monthCents = o.optInt("monthCents", 0);
                c.balanceCents = o.optInt("balanceCents", 0);
                JSONObject streak = o.optJSONObject("streak");
                if (streak != null) c.streakCurrent = streak.optInt("current", 0);
                JSONObject counts = o.optJSONObject("counts");
                if (counts != null) {
                    Iterator<String> keys = counts.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        try {
                            c.counts.put(Integer.parseInt(key), counts.optInt(key, 0));
                        } catch (NumberFormatException ignored) {
                            // Clave no numérica: se ignora.
                        }
                    }
                }
                children.add(c);
            }
        }

        return new WidgetData(tasks, children, root.optBoolean("monthClosed", false));
    }

    Child childById(int id) {
        for (Child c : children) {
            if (c.id == id) return c;
        }
        return null;
    }
}
