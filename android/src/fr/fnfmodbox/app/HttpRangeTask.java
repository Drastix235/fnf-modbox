package fr.fnfmodbox.app;

import org.json.JSONObject;

/** Lit un petit morceau d'un fichier GameBanana (sert à lire la fiche d'un mod dans son .zip sans tout télécharger). */
public class HttpRangeTask implements Runnable {
    private final MainActivity activity;
    private final long fileId;
    private final String range;
    private final int cb;
    HttpRangeTask(MainActivity a, long f, String r, int c) { activity = a; fileId = f; range = r; cb = c; }

    @Override
    public void run() {
        boolean ok = true;
        String text;
        try {
            text = Net.getRange("https://gamebanana.com/dl/" + fileId, range);
        } catch (Exception e) {
            ok = false;
            text = String.valueOf(e.getMessage());
        }
        activity.callJs("window.__cb(" + cb + "," + ok + "," + JSONObject.quote(text) + ")");
    }
}
