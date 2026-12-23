package com.cibervanon.appcasa.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Pantalla para conectar el widget con el NAS (dirección, cuenta y contraseña o PIN). */
public class ConfigActivity extends Activity {
    private EditText urlInput;
    private EditText secretInput;
    private Button accountsButton;
    private Button saveButton;
    private RadioGroup accountsGroup;
    private TextView statusText;
    private TextView connectedText;

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final List<ApiClient.Account> accounts = new ArrayList<>();
    private ApiClient.Account selected;
    private String loadedBaseUrl = "";
    private boolean settingUrl = false;
    private boolean configuring = false;
    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Intent intent = getIntent();
        if (intent != null && AppWidgetManager.ACTION_APPWIDGET_CONFIGURE.equals(intent.getAction())) {
            configuring = true;
            widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) setResult(RESULT_CANCELED);
            // Si ya hay una sesión guardada, el nuevo widget se añade sin volver a pedir la clave.
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID && Prefs.hasSession(this)) {
                Intent result = new Intent();
                result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
                setResult(RESULT_OK, result);
                CasaWidgetProvider.requestRefresh(this);
                finish();
                return;
            }
        }

        setContentView(R.layout.activity_config);

        urlInput = findViewById(R.id.urlInput);
        secretInput = findViewById(R.id.secretInput);
        accountsButton = findViewById(R.id.accountsButton);
        saveButton = findViewById(R.id.saveButton);
        accountsGroup = findViewById(R.id.accountsContainer);
        statusText = findViewById(R.id.statusText);
        connectedText = findViewById(R.id.connectedText);

        settingUrl = true;
        urlInput.setText(Prefs.baseUrl(this));
        settingUrl = false;

        if (Prefs.hasSession(this)) {
            connectedText.setVisibility(View.VISIBLE);
            connectedText.setText("Conectado como " + Prefs.name(this)
                    + (Prefs.isAdmin(this) ? " (padre/madre)" : " (hijo/a)")
                    + ". Para usar otra cuenta, pulsa «Ver cuentas» y vuelve a entrar.");
        }

        urlInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (settingUrl) return;
                String normalized = ApiClient.normalizeUrl(s.toString());
                if (!loadedBaseUrl.isEmpty() && !normalized.equals(loadedBaseUrl)) {
                    clearAccounts("La dirección ha cambiado. Pulsa «Ver cuentas» para cargar las cuentas.");
                }
            }
        });

        accountsGroup.setOnCheckedChangeListener((group, checkedId) -> {
            View v = group.findViewById(checkedId);
            if (v != null && v.getTag() instanceof ApiClient.Account) {
                selected = (ApiClient.Account) v.getTag();
                secretInput.setText("");
                applySecretField(selected);
                saveButton.setEnabled(true);
                statusText.setText("Escribe tu " + ("child".equals(selected.role) ? "PIN de 4 números." : "contraseña."));
            }
        });

        accountsButton.setOnClickListener(v -> loadAccounts());
        saveButton.setOnClickListener(v -> doLogin());
    }

    private void loadAccounts() {
        hideKeyboard();
        String base = ApiClient.normalizeUrl(urlInput.getText().toString());
        if (!ApiClient.isValidUrl(base)) {
            statusText.setText("Escribe una dirección válida, por ejemplo http://192.168.1.50:8080");
            return;
        }
        if (!base.equals(urlInput.getText().toString())) {
            settingUrl = true;
            urlInput.setText(base);
            settingUrl = false;
        }
        setBusy(true);
        statusText.setText("Buscando cuentas en el NAS…");
        io.execute(() -> {
            try {
                List<ApiClient.Account> list = ApiClient.fetchAccounts(base);
                ui.post(() -> {
                    setBusy(false);
                    loadedBaseUrl = base;
                    showAccounts(list);
                });
            } catch (Exception e) {
                ui.post(() -> {
                    setBusy(false);
                    statusText.setText(ApiClient.friendlyError(e));
                });
            }
        });
    }

    private void showAccounts(List<ApiClient.Account> list) {
        accounts.clear();
        accounts.addAll(list);
        accountsGroup.removeAllViews();
        selected = null;
        saveButton.setEnabled(false);
        secretInput.setText("");

        if (accounts.isEmpty()) {
            statusText.setText("No hay cuentas activas. Completa el asistente en la app del NAS desde el navegador y vuelve a intentarlo.");
            return;
        }

        int savedId = Prefs.userId(this);
        int toCheck = View.NO_ID;
        for (ApiClient.Account a : accounts) {
            RadioButton rb = new RadioButton(this);
            rb.setId(View.generateViewId());
            rb.setText(a.label());
            rb.setTextColor(Color.WHITE);
            rb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
            rb.setPadding(0, dp(10), 0, dp(10));
            rb.setTag(a);
            accountsGroup.addView(rb);
            if (a.id == savedId) toCheck = rb.getId();
        }

        statusText.setText("Elige tu cuenta y escribe tu contraseña o PIN.");
        if (toCheck != View.NO_ID) accountsGroup.check(toCheck);
    }

    private void clearAccounts(String message) {
        accounts.clear();
        accountsGroup.removeAllViews();
        selected = null;
        loadedBaseUrl = "";
        secretInput.setText("");
        secretInput.setHint("Contraseña o PIN");
        saveButton.setEnabled(false);
        if (message != null) statusText.setText(message);
    }

    private void applySecretField(ApiClient.Account account) {
        if ("child".equals(account.role)) {
            secretInput.setHint("PIN de 4 números");
            secretInput.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
            secretInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(4)});
        } else {
            secretInput.setHint("Contraseña");
            secretInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
            secretInput.setFilters(new InputFilter[0]);
        }
        secretInput.setSelection(secretInput.getText().length());
    }

    private void doLogin() {
        hideKeyboard();
        if (selected == null) {
            statusText.setText("Elige primero tu cuenta de la lista.");
            return;
        }
        String base = ApiClient.normalizeUrl(urlInput.getText().toString());
        if (!ApiClient.isValidUrl(base)) {
            statusText.setText("Escribe una dirección válida del NAS.");
            return;
        }
        if (!base.equals(loadedBaseUrl)) {
            statusText.setText("La dirección ha cambiado. Pulsa «Ver cuentas» otra vez.");
            return;
        }
        String secret = secretInput.getText().toString().trim();
        if ("child".equals(selected.role) && !secret.matches("\\d{4}")) {
            statusText.setText("El PIN debe tener 4 números.");
            return;
        }
        if (secret.isEmpty()) {
            statusText.setText("Escribe tu contraseña o PIN.");
            return;
        }

        final ApiClient.Account account = selected;
        setBusy(true);
        statusText.setText("Entrando como " + account.name + "…");
        io.execute(() -> {
            try {
                ApiClient.LoginResult login = ApiClient.login(base, account.id, secret);
                Prefs.saveSession(this, base, login.cookie, account.id, account.name, account.role,
                        account.color, account.avatar, login.familyName);
                ui.post(() -> {
                    setBusy(false);
                    CasaWidgetProvider.requestRefresh(this);
                    Toast.makeText(this, "Cuenta guardada. Añade el widget a la pantalla de inicio.", Toast.LENGTH_LONG).show();
                    if (configuring && widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                        Intent result = new Intent();
                        result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
                        setResult(RESULT_OK, result);
                    }
                    finish();
                });
            } catch (Exception e) {
                ui.post(() -> {
                    setBusy(false);
                    statusText.setText(ApiClient.friendlyError(e));
                });
            }
        });
    }

    private void setBusy(boolean busy) {
        accountsButton.setEnabled(!busy);
        saveButton.setEnabled(!busy && selected != null);
        urlInput.setEnabled(!busy);
        secretInput.setEnabled(!busy);
        for (int i = 0; i < accountsGroup.getChildCount(); i++) {
            accountsGroup.getChildAt(i).setEnabled(!busy);
        }
    }

    private void hideKeyboard() {
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        View focus = getCurrentFocus();
        if (imm != null) {
            imm.hideSoftInputFromWindow((focus != null ? focus : urlInput).getWindowToken(), 0);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onDestroy() {
        io.shutdownNow();
        super.onDestroy();
    }
}
