package fr.fnfmodbox.app;

import android.app.AlertDialog;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/** Boîtes confirm()/alert() de la page, au nom de l'appli (et pas « The page at file:// says »). */
public class JsDialogs extends WebChromeClient {
    private final MainActivity activity;
    JsDialogs(MainActivity a) { activity = a; }

    @Override
    public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
        DialogResult r = new DialogResult(result);
        new AlertDialog.Builder(activity)
                .setTitle("FNF ModBox")
                .setMessage(message)
                .setPositiveButton("OK", r)
                .setNegativeButton(L.t("Annuler", "Cancel"), r)
                .setOnCancelListener(r)
                .show();
        return true;
    }

    @Override
    public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
        DialogResult r = new DialogResult(result);
        new AlertDialog.Builder(activity)
                .setTitle("FNF ModBox")
                .setMessage(message)
                .setPositiveButton("OK", r)
                .setOnCancelListener(r)
                .show();
        return true;
    }
}
