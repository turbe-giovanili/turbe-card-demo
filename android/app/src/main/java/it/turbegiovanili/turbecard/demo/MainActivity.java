package it.turbegiovanili.turbecard.demo;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private static final String ASSET_DIRECTORY = "/android_asset/web/";
    private static final String WEB_ROOT = "file://" + ASSET_DIRECTORY;
    private static final String START_PAGE = WEB_ROOT + "index.html";
    private static final String STATE_ASSET_ROOT = "assetRoot";
    private static final String ALERT_INVITATION_SEEN = "alertInvitationSeen";
    private WebView web;
    private AlertDialog alertInvitation;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(38, 21, 34));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " TurbeCardAndroid");
        // Android makes the APK's own assets available with general file access disabled.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                if (isBundledPage(target)) return false;
                if (request.isForMainFrame() && request.hasGesture()) {
                    if ("turbe://avvisi".equals(target.toString())) {
                        openProximitySettings(false);
                    } else if ("https".equals(target.getScheme())) {
                        openExternal(new Intent(Intent.ACTION_VIEW, target), "Installa un browser per aprire il sito ufficiale.");
                    } else if ("mailto:info@turbegiovanili.it".equals(target.toString())) {
                        openExternal(new Intent(Intent.ACTION_SENDTO, target), "Configura un’app di posta sul telefono.");
                    }
                }
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        root.requestApplyInsets();
        if (state == null || !WEB_ROOT.equals(state.getString(STATE_ASSET_ROOT)) ||
                web.restoreState(state) == null) {
            loadStartPage(getIntent());
        }
        ProximityAlerts.restoreIfNeeded(this);
    }

    @Override
    protected void onPostResume() {
        super.onPostResume();
        if (getPreferences(MODE_PRIVATE).getBoolean(ALERT_INVITATION_SEEN, false)) return;
        if (ProximityAlerts.enabled(this)) {
            rememberAlertInvitation();
            return;
        }
        if (getIntent().hasExtra(ProximityAlerts.EXTRA_STORE)
                || (alertInvitation != null && alertInvitation.isShowing())) return;

        alertInvitation = new AlertDialog.Builder(this)
            .setTitle("Scopri le convenzioni vicino a te")
            .setMessage("Turbe Card usa la posizione precisa per avvisarti quando passi vicino a un’attività "
                + "convenzionata, anche con l’app in sottofondo. La posizione resta sul telefono.")
            .setPositiveButton("Attiva gli avvisi", (dialog, button) -> openProximitySettings(true))
            .setNegativeButton("Più tardi", (dialog, button) -> rememberAlertInvitation())
            .setOnCancelListener(dialog -> rememberAlertInvitation())
            .show();
    }

    private void rememberAlertInvitation() {
        getPreferences(MODE_PRIVATE).edit().putBoolean(ALERT_INVITATION_SEEN, true).apply();
    }

    private void openProximitySettings(boolean startSetup) {
        rememberAlertInvitation();
        startActivity(new Intent(this, ProximityActivity.class)
            .putExtra(ProximityActivity.EXTRA_START_SETUP, startSetup));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        loadStartPage(intent);
    }

    private void loadStartPage(Intent intent) {
        ProximityAlerts.Store store = ProximityAlerts.store(intent.getIntExtra(ProximityAlerts.EXTRA_STORE, 0));
        web.loadUrl(store == null ? START_PAGE : START_PAGE + "#card?attivita=" + Uri.encode(store.slug));
    }

    private void openExternal(Intent intent, String unavailableMessage) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException unavailable) {
            Toast.makeText(this, unavailableMessage, Toast.LENGTH_SHORT).show();
        }
    }

    private static boolean isBundledPage(Uri uri) {
        if (!"file".equals(uri.getScheme())) return false;
        String authority = uri.getAuthority();
        if (authority != null && !authority.isEmpty()) return false;
        String path = uri.getPath();
        return (ASSET_DIRECTORY + "index.html").equals(path)
            || (ASSET_DIRECTORY + "gioco.html").equals(path)
            || (ASSET_DIRECTORY + "giro-perfetto.html").equals(path)
            || (ASSET_DIRECTORY + "vero-o-turbato.html").equals(path);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        state.putString(STATE_ASSET_ROOT, WEB_ROOT);
        web.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (alertInvitation != null) alertInvitation.dismiss();
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
