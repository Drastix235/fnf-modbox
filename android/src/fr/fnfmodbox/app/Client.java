package fr.fnfmodbox.app;

import android.content.Intent;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Les liens externes s'ouvrent dans le navigateur, jamais dans l'appli. */
public class Client extends WebViewClient {
    private final MainActivity activity;
    Client(MainActivity a) { activity = a; }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
        Uri u = req.getUrl();
        String sc = u.getScheme();
        if ("http".equals(sc) || "https".equals(sc)) {
            try { activity.startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
        }
        return true;
    }
}
