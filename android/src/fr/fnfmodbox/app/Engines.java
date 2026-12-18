package fr.fnfmodbox.app;

import android.content.pm.PackageManager;
import org.json.JSONArray;
import org.json.JSONObject;

/** Le jeu dans lequel les mods se lancent : l'appli officielle Friday Night Funkin' (Play Store). */
public final class Engines {
    static final String PKG = "me.funkin.fnf";
    static final String LABEL = "Friday Night Funkin'";

    private Engines() {}

    /** Version installée (ex. « 0.8.8 »), ou "" si le jeu n'est pas là. */
    static String version() {
        try {
            String v = JobManager.ctx.getPackageManager().getPackageInfo(PKG, 0).versionName;
            return v == null ? "?" : v;
        } catch (PackageManager.NameNotFoundException e) {
            return "";
        }
    }

    static String toJson() {
        JSONArray a = new JSONArray();
        try {
            String v = version();
            a.put(new JSONObject().put("id", "funkin").put("label", LABEL).put("version", v)
                    .put("installed", !v.isEmpty()).put("ready", GameFolder.connected())
                    .put("mods", "Friday Night Funkin' › mods"));
        } catch (Exception ignored) {}
        return a.toString();
    }
}
