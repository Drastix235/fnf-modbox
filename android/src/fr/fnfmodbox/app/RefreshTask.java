package fr.fnfmodbox.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** Supprime, active ou désactive des mods puis relit la liste, sans bloquer l'affichage. */
public class RefreshTask implements Runnable {
    static final int LIST = 0, DELETE = 1, ENABLE = 2, DISABLE = 3;
    private final int action;
    private final JSONArray folders;
    RefreshTask(int a, JSONArray f) { action = a; folders = f; }

    static void start(int action, JSONArray folders) { new Thread(new RefreshTask(action, folders), "modbox-mods").start(); }

    @Override
    public void run() {
        synchronized (GameFolder.class) {
            String err = null;
            for (int i = 0; i < folders.length(); i++) {
                try {
                    String f = folders.getString(i);
                    if (action == DELETE) GameFolder.deleteMod(f);
                    else if (action != LIST) GameFolder.setEnabled(f, action == ENABLE);
                } catch (Exception e) {
                    err = Util.humanError(e);
                }
            }
            boolean changed = GameFolder.refresh();
            MainActivity a = MainActivity.current;
            if (a != null && (changed || action != LIST)) {
                a.callJs("window.onModsChanged && onModsChanged(" + (err == null ? "" : JSONObject.quote(err)) + ")");
            }
        }
    }
}
