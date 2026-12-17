package fr.fnfmodbox.app;

import org.json.JSONObject;

/** GET en arrière-plan, la réponse revient à la page via window.__cb(id, ok, texte). */
public class HttpGetTask implements Runnable {
    private final MainActivity activity;
    private final String url;
    private final int cb;
    HttpGetTask(MainActivity a, String u, int c) { activity = a; url = u; cb = c; }

    @Override
    public void run() {
        boolean ok = true;
        String text;
        try {
            text = Net.getText(url);
        } catch (Exception e) {
            ok = false;
            text = String.valueOf(e.getMessage());
        }
        activity.callJs("window.__cb(" + cb + "," + ok + "," + JSONObject.quote(text) + ")");
    }
}
