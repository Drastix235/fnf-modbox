package fr.fnfmodbox.app;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.widget.FrameLayout;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Écran unique : l'interface est en HTML (assets/web), le natif passe par Bridge. */
public class MainActivity extends Activity {
    static MainActivity current;
    WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        JobManager.init(getApplicationContext());
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(0xFF120A26);
            getWindow().setNavigationBarColor(0xFF120A26);
        }
        web = new WebView(this);
        web.setBackgroundColor(0xFF120A26);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new Client(this));
        web.setWebChromeClient(new JsDialogs(this)); // confirm() / alert() en français
        web.addJavascriptInterface(new Bridge(this), "Native");
        // Android 15+ dessine l'appli sous les barres système : on décale le contenu.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF120A26);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener(new InsetsListener());
        setContentView(root);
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

    void keepScreenOn(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    void callJs(String script) {
        runOnUiThread(new JsRunner(this, script));
    }
}
