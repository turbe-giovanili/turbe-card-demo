package it.turbegiovanili.turbecard.demo;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;
import java.util.concurrent.TimeUnit;

public final class ProximityActivity extends Activity {
    static final String EXTRA_START_SETUP = "startAlertSetup";
    private static final int PLUM = Color.rgb(38, 21, 34);
    private static final int PRECISE_PERMISSION_REQUEST = 1;
    private static final int SAMPLE_PERMISSION_REQUEST = 2;
    private static final int BACKGROUND_PERMISSION_REQUEST = 3;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4;
    private static final String[] CHECK_PROVIDERS = {
        LocationManager.FUSED_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER
    };
    private static final long MAX_CHECK_LOCATION_AGE_NANOS = TimeUnit.SECONDS.toNanos(30);
    private static final float MAX_CHECK_ACCURACY_METERS = 1000;
    private LinearLayout content;
    private TextView status;
    private Button primary;
    private Button turnOff;
    private Button cancelSetup;
    private Button appSettings;
    private Button checkNow;
    private TextView sampleResult;
    private TextView checkResult;
    private boolean setupRequested;
    private boolean startSetupOnResume;
    private boolean waitingForBackgroundSettings;
    private boolean samplePermissionRequested;
    private Runnable nextRuntimePermission;
    private LocationListener testListener;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable checkTimeout =
        () -> finishCheck("Android non ha fornito una posizione abbastanza precisa. Verifica che la posizione sia accesa e riprova.");

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) {
            setupRequested = state.getBoolean("setupRequested");
            waitingForBackgroundSettings = state.getBoolean("waitingForBackgroundSettings");
            samplePermissionRequested = state.getBoolean("samplePermissionRequested");
        } else {
            startSetupOnResume = getIntent().getBooleanExtra(EXTRA_START_SETUP, false);
            setupRequested = startSetupOnResume;
        }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PLUM);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(Color.rgb(252, 247, 250));
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(20), dp(16), dp(20), dp(24));
        scroll.addView(content);
        root.addView(scroll);
        setContentView(root);
        root.requestApplyInsets();

        button("Torna all’app", this::finish);
        heading("Avvisi di vicinanza", 28, 14);
        text("Se attivi gli avvisi, Android usa la posizione precisa anche con l’app in sottofondo "
            + "per avvisarti entro il raggio di prova di " + ProximityAlerts.RADIUS_LABEL + ". "
            + "La posizione resta sul telefono e l’app non conserva gli spostamenti.", 16, false, 8);
        status = text("", 16, true, 16);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        primary = button("", null);
        turnOff = button("Disattiva gli avvisi", () -> {
            finishCheck("");
            ProximityAlerts.disable(this);
            setupRequested = false;
            showStatus();
        });
        cancelSetup = button("Annulla attivazione", () -> {
            setupRequested = false;
            showStatus();
        });
        appSettings = button("Impostazioni dell’app", this::openAppSettings);
        checkNow = button("Controlla adesso", this::checkNearby);
        checkResult = text("", 15, false, 6);
        checkResult.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        heading("Prova senza posizione", 20, 16);
        button("Invia una notifica di prova", this::sendSample);
        sampleResult = text("", 15, false, 6);
        sampleResult.setVisibility(View.GONE);
        sampleResult.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);

        heading("Attività pilota a Ravenna", 20, 18);
        for (ProximityAlerts.Store store : ProximityAlerts.STORES) {
            text(store.name, 16, true, 10);
            text(store.address, 15, false, 2);
        }
        text("Premi «Controlla adesso» per provare dalla tua posizione, anche se sei già nell’area. "
            + "Gli avvisi automatici possono arrivare più tardi e si ripetono al massimo una volta all’ora per attività.",
            15, false, 18);
        ProximityAlerts.createChannel(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        ProximityAlerts.restoreIfNeeded(this);
        boolean advance = startSetupOnResume
            || (waitingForBackgroundSettings && ProximityAlerts.hasBackgroundLocation(this));
        startSetupOnResume = false;
        waitingForBackgroundSettings = false;
        refreshSetup(advance);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == SAMPLE_PERMISSION_REQUEST) {
            if (ProximityAlerts.notifySample(this)) showSampleResult("Notifica di prova inviata. Guarda nel pannello delle notifiche.");
            else showSampleResult("Per ricevere la prova, consenti le notifiche della Turbe Card.");
            refreshSetup(false);
        } else if (code == PRECISE_PERMISSION_REQUEST) {
            refreshSetup(ProximityAlerts.hasPreciseLocation(this));
        } else if (code == BACKGROUND_PERMISSION_REQUEST) {
            refreshSetup(ProximityAlerts.hasBackgroundLocation(this));
        } else if (code == NOTIFICATION_PERMISSION_REQUEST) {
            refreshSetup(false);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("setupRequested", setupRequested);
        state.putBoolean("waitingForBackgroundSettings", waitingForBackgroundSettings);
        state.putBoolean("samplePermissionRequested", samplePermissionRequested);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onStop() {
        if (testListener != null) finishCheck("");
        super.onStop();
    }

    private void showStatus() {
        boolean enabled = ProximityAlerts.enabled(this);
        nextRuntimePermission = null;
        turnOff.setVisibility(enabled ? View.VISIBLE : View.GONE);
        cancelSetup.setVisibility(!enabled && setupRequested ? View.VISIBLE : View.GONE);
        primary.setVisibility(View.VISIBLE);
        appSettings.setVisibility(View.GONE);
        checkNow.setVisibility(View.GONE);
        checkResult.setVisibility(View.GONE);
        String paused = enabled ? "Avvisi in pausa. " : "Avvisi spenti. ";

        if (!enabled && !setupRequested) {
            showAction("Avvisi automatici disattivati.", "Attiva gli avvisi di vicinanza", () -> {
                setupRequested = true;
                refreshSetup(true);
            });
        } else if (!ProximityAlerts.hasPreciseLocation(this)) {
            appSettings.setVisibility(View.VISIBLE);
            showPermission(paused + "Per iniziare, consenti la posizione precisa mentre usi l’app.",
                "Consenti posizione precisa", PRECISE_PERMISSION_REQUEST,
                Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION);
        } else if (!ProximityAlerts.hasBackgroundLocation(this)) {
            if (Build.VERSION.SDK_INT >= 30) {
                String label = getPackageManager().getBackgroundPermissionOptionLabel().toString();
                showAction(paused + "Apri Autorizzazioni → Posizione, scegli «" + label
                    + "» e poi torna qui.", "Apri permessi di posizione", () -> {
                        waitingForBackgroundSettings = setupRequested;
                        openAppSettings();
                    });
            } else {
                appSettings.setVisibility(View.VISIBLE);
                showPermission(paused + "Consenti la posizione in sottofondo per ricevere gli avvisi a schermo chiuso.",
                    "Consenti posizione in sottofondo", BACKGROUND_PERMISSION_REQUEST,
                    Manifest.permission.ACCESS_BACKGROUND_LOCATION);
            }
        } else if (!ProximityAlerts.notificationsOn(this)) {
            if (Build.VERSION.SDK_INT >= 33
                    && !ProximityAlerts.hasPermission(this, Manifest.permission.POST_NOTIFICATIONS)) {
                appSettings.setVisibility(View.VISIBLE);
                showPermission(paused + "Consenti le notifiche della Turbe Card.", "Consenti notifiche",
                    NOTIFICATION_PERMISSION_REQUEST, Manifest.permission.POST_NOTIFICATIONS);
            } else {
                showAction(paused + "Abilita le notifiche per «Convenzioni vicine».",
                    "Apri impostazioni notifiche", this::openNotificationSettings);
            }
        } else if (!ProximityAlerts.locationOn(this)) {
            showAction(paused + "Accendi la posizione del telefono.", "Apri impostazioni posizione",
                () -> startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)));
        } else if (enabled) {
            status.setText("Avvisi attivi. Posizione autorizzata anche in sottofondo.");
            primary.setVisibility(View.GONE);
            checkNow.setVisibility(View.VISIBLE);
            if (checkResult.length() > 0) checkResult.setVisibility(View.VISIBLE);
        } else {
            showAction("Impossibile attivare gli avvisi. Verifica la posizione del telefono e riprova.",
                "Riprova l’attivazione", () -> refreshSetup(false));
        }
    }

    private void refreshSetup(boolean advance) {
        if (setupRequested && ProximityAlerts.ready(this) && ProximityAlerts.enable(this)) {
            setupRequested = false;
        }
        showStatus();
        if (setupRequested && advance && nextRuntimePermission != null) {
            nextRuntimePermission.run();
        }
    }

    private void showPermission(String message, String label, int request, String... permissions) {
        nextRuntimePermission = () -> requestPermissions(permissions, request);
        showAction(message, label, nextRuntimePermission);
    }

    private void sendSample() {
        if (ProximityAlerts.notifySample(this)) {
            showSampleResult("Notifica di prova inviata. Guarda nel pannello delle notifiche.");
        } else if (Build.VERSION.SDK_INT >= 33
                && !ProximityAlerts.hasPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                && (!samplePermissionRequested || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
            samplePermissionRequested = true;
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, SAMPLE_PERMISSION_REQUEST);
        } else {
            showSampleResult("Abilita le notifiche e poi premi di nuovo «Invia una notifica di prova».");
            openNotificationSettings();
        }
    }

    private void showSampleResult(String message) {
        sampleResult.setText(message);
        sampleResult.setVisibility(View.VISIBLE);
    }

    @SuppressWarnings("deprecation")
    private void checkNearby() {
        LocationManager locations = getSystemService(LocationManager.class);
        checkNow.setEnabled(false);
        checkResult.setVisibility(View.VISIBLE);
        checkResult.setText("Controllo la tua posizione…");
        testListener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (testListener == this && isRecentAndAccurate(location)) reportLocation(location);
            }

            @Override
            public void onProviderDisabled(String provider) {
                if (!ProximityAlerts.locationOn(ProximityActivity.this)) {
                    finishCheck("Posizione spenta. Accendila e riprova.");
                }
            }

            @Override public void onProviderEnabled(String provider) {}
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
        };
        try {
            List<String> available = locations.getProviders(true);
            Location recent = null;
            boolean listening = false;
            for (String provider : CHECK_PROVIDERS) {
                if (!available.contains(provider)) continue;
                Location cached = locations.getLastKnownLocation(provider);
                if (isRecentAndAccurate(cached)
                        && (recent == null || cached.getElapsedRealtimeNanos() > recent.getElapsedRealtimeNanos())) {
                    recent = cached;
                }
                locations.requestLocationUpdates(provider, 1000, 0, testListener, Looper.getMainLooper());
                listening = true;
            }
            if (recent != null) {
                reportLocation(recent);
            } else if (listening) {
                handler.postDelayed(checkTimeout, 25000);
            } else {
                finishCheck("Posizione non disponibile. Controlla la posizione del telefono e riprova.");
            }
        } catch (IllegalArgumentException | SecurityException unavailable) {
            finishCheck("Posizione non disponibile. Verifica le autorizzazioni e riprova.");
        }
    }

    private static boolean isRecentAndAccurate(Location location) {
        if (location == null || !location.hasAccuracy() || location.getAccuracy() > MAX_CHECK_ACCURACY_METERS) {
            return false;
        }
        long age = SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos();
        return age >= 0 && age <= MAX_CHECK_LOCATION_AGE_NANOS;
    }

    private void reportLocation(Location location) {
        ProximityAlerts.Store nearest = null;
        float nearestDistance = ProximityAlerts.RADIUS_METERS;
        float[] distance = new float[1];
        for (ProximityAlerts.Store store : ProximityAlerts.STORES) {
            Location.distanceBetween(location.getLatitude(), location.getLongitude(),
                store.latitude, store.longitude, distance);
            if (distance[0] <= nearestDistance) {
                nearest = store;
                nearestDistance = distance[0];
            }
        }
        if (nearest == null) {
            finishCheck("Posizione rilevata. Sei fuori dal raggio di prova di " + ProximityAlerts.RADIUS_LABEL + ".");
        } else if (ProximityAlerts.notifyLocationCheck(this, nearest)) {
            finishCheck("Posizione verificata. Notifica di prova inviata per " + nearest.name + ".");
        } else {
            finishCheck("Posizione verificata. Controlla le autorizzazioni per ricevere la notifica.");
        }
    }

    private void finishCheck(String message) {
        handler.removeCallbacks(checkTimeout);
        if (testListener != null) {
            getSystemService(LocationManager.class).removeUpdates(testListener);
            testListener = null;
        }
        checkNow.setEnabled(true);
        checkResult.setText(message);
        checkResult.setVisibility(message.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private void showAction(String message, String label, Runnable action) {
        status.setText(message);
        primary.setText(label);
        primary.setOnClickListener(view -> action.run());
    }

    private void openAppSettings() {
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", getPackageName(), null)));
    }

    private void openNotificationSettings() {
        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    private TextView text(String value, int size, boolean bold, int topMargin) {
        TextView text = new TextView(this);
        text.setText(value);
        text.setTextSize(size);
        text.setTextColor(PLUM);
        if (bold) text.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        layout.topMargin = dp(topMargin);
        content.addView(text, layout);
        return text;
    }

    private void heading(String value, int size, int topMargin) {
        TextView heading = text(value, size, true, topMargin);
        if (Build.VERSION.SDK_INT >= 28) heading.setAccessibilityHeading(true);
    }

    private Button button(String label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        if (action != null) button.setOnClickListener(view -> action.run());
        content.addView(button, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return button;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
