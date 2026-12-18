package fr.fnfmodbox.app;

import org.json.JSONObject;

/** Un téléchargement / installation en cours ou terminé. */
public class Job {
    int id;
    String kind;        // mod | apk | engine
    String title = "";
    String image = "";
    String state = "queued"; // queued | download | extract | done | apk | error | cancelled
    String message = "";
    volatile long total = -1, done = 0;
    volatile boolean cancelled;

    // paramètres
    long modId, fileId;
    String fileName = "";
    String engineId = "";
    String apkPath = "";

    JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("id", id).put("kind", kind).put("title", title).put("image", image)
             .put("state", state).put("message", message).put("total", total).put("done", done)
             .put("modId", modId).put("engineId", engineId).put("apk", apkPath.length() > 0);
        } catch (Exception ignored) {}
        return o;
    }
}
