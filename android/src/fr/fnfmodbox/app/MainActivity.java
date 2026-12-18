package fr.fnfmodbox.app;

import android.app.Activity;
import android.os.Build;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Écran unique : l'interface est en HTML (assets/web), le natif passe par Bridge. */
public class MainActivity extends Activity {
    static MainActivity current;
    WebView web;
    FrameLayout root;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        JobManager.init(getApplicationContext());
        preferHighRefreshRate();
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setOffscreenPreRaster(true); // défilement plus fluide (la page est pré-dessinée)
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new Client(this));
        web.setWebChromeClient(new JsDialogs(this)); // confirm() / alert() en français
        web.addJavascriptInterface(new Bridge(this), "Native");
        // Android 15+ dessine l'appli sous les barres système : on décale le contenu.
        root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener(new InsetsListener());
        setContentView(root);
        String t = getSharedPreferences("modbox", MODE_PRIVATE).getString("theme", "");
        boolean night = (getResources().getConfiguration().uiMode & 0x30) == 0x20;
        applyTheme("dark".equals(t) || ("auto".equals(t) && night));
        // Android 13+ : retour (et geste « retour prédictif » d'Android 16+).
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, new BackInvoked(this));
        }
        web.loadUrl("file:///android_asset/web/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        current = this;
        callJs("window.onNativeResume && onNativeResume()");
        RefreshTask.start(RefreshTask.LIST, new org.json.JSONArray());
    }

    /** Retour du sélecteur : le dossier du jeu a été choisi. */
    @Override
    protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        if (request != GameFolder.REQUEST || result != RESULT_OK || data == null || data.getData() == null) return;
        String err = GameFolder.picked(data.getData());
        callJs("toast(" + org.json.JSONObject.quote(err == null ? L.t("Dossier du jeu connecté ✓", "Game folder connected ✓") : err) + "); onNativeResume()");
        RefreshTask.start(RefreshTask.LIST, new org.json.JSONArray());
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (current == this) current = null;
    }

    @Override
    protected void onDestroy() {
        if (current == this) current = null;
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /** Laisse la page gérer le retour (fermer une fiche) avant de quitter. */
    @Override
    public void onBackPressed() {
        handleBack();
    }

    void handleBack() {
        web.evaluateJavascript("(window.onBack && onBack()) ? 'true' : 'false'", new BackCallback(this));
    }

    /** Couleurs du fond et des barres système selon le thème (clair par défaut). */
    void applyTheme(boolean dark) {
        int bg = dark ? 0xFF07060F : 0xFFEEF0F7;
        getWindow().setBackgroundDrawable(new ColorDrawable(bg));
        if (root != null) root.setBackgroundColor(bg);
        if (web != null) web.setBackgroundColor(bg);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(bg);
            getWindow().setNavigationBarColor(bg);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(dark ? 0 : light, light);
        } else {
            View d = getWindow().getDecorView();
            int f = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            d.setSystemUiVisibility(dark ? d.getSystemUiVisibility() & ~f : d.getSystemUiVisibility() | f);
        }
    }

    /** Demande le taux de rafraîchissement le plus élevé de l'écran (90 / 120 Hz) à la même résolution. */
    void preferHighRefreshRate() {
        try {
            Display d = getWindowManager().getDefaultDisplay();
            Display.Mode cur = d.getMode(), best = cur;
            for (Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight()
                        && m.getRefreshRate() > best.getRefreshRate()) best = m;
            }
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.preferredDisplayModeId = best.getModeId();
            getWindow().setAttributes(lp);
        } catch (Exception ignored) {}
    }

    void keepScreenOn(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    void callJs(String script) {
        runOnUiThread(new JsRunner(this, script));
    }
}
