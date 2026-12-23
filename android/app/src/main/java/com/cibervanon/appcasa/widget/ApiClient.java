package com.cibervanon.appcasa.widget;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import javax.net.ssl.SSLException;

/** Cliente mínimo de la API de AppCasa (sin librerías externas). */
final class ApiClient {
    static final class ApiException extends Exception {
        final int status;

        ApiException(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    static final class Account {
        int id;
        String name;
        String role;
        String color;
        String avatar;

        String label() {
            String a = avatar == null || avatar.isEmpty() ? "🙂" : avatar;
            String r = "admin".equals(role) ? "padre/madre" : "hijo/a";
            return a + "  " + name + "  ·  " + r;
        }
    }

    static final class LoginResult {
        String cookie;
        String familyName;
    }

    private static final class Resp {
        final String body;
        final String cookie;

        Resp(String body, String cookie) {
            this.body = body;
            this.cookie = cookie;
        }
    }

    private ApiClient() {}

    static String normalizeUrl(String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.isEmpty()) return "";
        if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://" + s;
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        return s;
    }

    static boolean isValidUrl(String url) {
        if (url == null || url.isEmpty()) return false;
        try {
            URL u = new URL(url);
            String host = u.getHost();
            return host != null && !host.isEmpty()
                    && ("http".equals(u.getProtocol()) || "https".equals(u.getProtocol()));
        } catch (Exception e) {
            return false;
        }
    }

    static List<Account> fetchAccounts(String baseUrl) throws IOException, ApiException {
        Resp r = request("GET", baseUrl + "/api/auth/accounts", null, null);
        try {
            JSONArray arr = new JSONArray(r.body);
            List<Account> out = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                Account a = new Account();
                a.id = o.optInt("id");
                a.name = o.optString("name", "");
                a.role = o.optString("role", "child");
                a.color = o.optString("color", "#0A84FF");
                a.avatar = o.optString("avatar", "");
                if (a.id > 0 && !a.name.isEmpty()) out.add(a);
            }
            return out;
        } catch (JSONException e) {
            throw new ApiException(0, "El NAS no ha devuelto una lista de cuentas válida.");
        }
    }

    static LoginResult login(String baseUrl, int userId, String secret) throws IOException, ApiException {
        JSONObject body = new JSONObject();
        try {
            body.put("userId", userId);
            body.put("secret", secret);
        } catch (JSONException ignored) {}
        Resp r = request("POST", baseUrl + "/api/auth/login", null, body.toString());
        if (r.cookie == null || r.cookie.isEmpty()) {
            throw new ApiException(0, "El NAS no ha devuelto la sesión. Prueba otra vez.");
        }
        LoginResult result = new LoginResult();
        result.cookie = r.cookie;
        result.familyName = "Nuestra casa";
        try {
            Resp me = request("GET", baseUrl + "/api/auth/me", result.cookie, null);
            JSONObject o = new JSONObject(me.body);
            String name = o.optString("familyName", "");
            if (!name.isEmpty()) result.familyName = name;
        } catch (Exception ignored) {
            // El nombre de la familia es opcional; se usa el de por defecto.
        }
        return result;
    }

    static String fetchHome(String baseUrl, String cookie) throws IOException, ApiException {
        return request("GET", baseUrl + "/api/home", cookie, null).body;
    }

    static String friendlyError(Throwable t) {
        if (t instanceof ApiException) {
            String msg = t.getMessage();
            return msg == null || msg.isEmpty() ? "El NAS ha devuelto un error." : msg;
        }
        if (t instanceof UnknownHostException) {
            return "No se encuentra el NAS. Revisa la dirección.";
        }
        if (t instanceof SocketTimeoutException) {
            return "El NAS tarda demasiado en responder. Revisa la dirección y la red.";
        }
        if (t instanceof ConnectException) {
            return "No se puede conectar con el NAS. Comprueba que está encendido y que estás en la misma Wi-Fi (o con Tailscale).";
        }
        if (t instanceof SSLException) {
            return "El certificado HTTPS no es válido en este móvil. Prueba con http://IP-DEL-NAS:8080 o revisa Tailscale.";
        }
        if (t instanceof IOException) {
            return "No hay conexión con el NAS. Comprueba la dirección y la red.";
        }
        String msg = t.getMessage();
        return "Ha ocurrido un error" + (msg == null || msg.isEmpty() ? "." : ": " + msg);
    }

    private static Resp request(String method, String urlText, String cookie, String jsonBody)
            throws IOException, ApiException {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlText);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(5000);
            conn.setRequestMethod(method);
            conn.setUseCaches(false);
            conn.setRequestProperty("Accept", "application/json");
            if (cookie != null && !cookie.isEmpty()) conn.setRequestProperty("Cookie", cookie);
            if (jsonBody != null) {
                byte[] bytes = jsonBody.getBytes(StandardCharsets.UTF_8);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
            }
            int code = conn.getResponseCode();
            InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String text = readAll(stream);
            if (code >= 400) throw new ApiException(code, extractError(text, code));

            String sessionCookie = null;
            Map<String, List<String>> headers = conn.getHeaderFields();
            if (headers != null) {
                for (Map.Entry<String, List<String>> e : headers.entrySet()) {
                    if (e.getKey() != null && e.getKey().equalsIgnoreCase("Set-Cookie") && e.getValue() != null) {
                        for (String value : e.getValue()) {
                            String c = parseSessionCookie(value);
                            if (c != null) sessionCookie = c;
                        }
                    }
                }
            }
            return new Resp(text, sessionCookie);
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String parseSessionCookie(String setCookie) {
        if (setCookie == null) return null;
        int semi = setCookie.indexOf(';');
        String first = (semi >= 0 ? setCookie.substring(0, semi) : setCookie).trim();
        if (first.startsWith("casa_session=") && first.length() > "casa_session=".length()) return first;
        return null;
    }

    private static String extractError(String text, int code) {
        try {
            JSONObject o = new JSONObject(text);
            String msg = o.optString("error", "");
            if (!msg.isEmpty()) return msg;
        } catch (Exception ignored) {}
        return "El NAS ha devuelto un error (código " + code + ").";
    }

    private static String readAll(InputStream stream) throws IOException {
        if (stream == null) return "";
        try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int n;
            while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }
}
