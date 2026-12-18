package fr.fnfmodbox.app;

import android.content.Context;
import android.content.Intent;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;

/** File d'attente : un seul téléchargement à la fois, dans un service au premier plan. */
public final class JobManager {
    static Context ctx;
    static final List<Job> jobs = new ArrayList<Job>();
    static int nextId = 1;
    static JobWorker worker;

    private JobManager() {}

    static synchronized void init(Context c) {
        if (ctx != null) return;
        ctx = c.getApplicationContext();
        // Les APK déjà installés ne servent plus : on libère la place après 1 jour.
        java.io.File[] old = new java.io.File(ctx.getExternalFilesDir(null), "apk").listFiles();
        if (old != null) {
            long limit = System.currentTimeMillis() - 24L * 3600 * 1000;
            for (java.io.File f : old) if (f.lastModified() < limit) f.delete();
        }
    }

    static synchronized Job add(Job j) {
        j.id = nextId++;
        jobs.add(0, j);
        if (worker == null) {
            worker = new JobWorker();
            worker.start();
            try {
                ctx.startForegroundService(new Intent(ctx, DownloadService.class));
            } catch (Exception ignored) {}
        }
        return j;
    }

    static synchronized Job next() {
        for (int i = jobs.size() - 1; i >= 0; i--) {
            Job j = jobs.get(i);
            if ("queued".equals(j.state)) return j;
        }
        worker = null;
        try { ctx.stopService(new Intent(ctx, DownloadService.class)); } catch (Exception ignored) {}
        return null;
    }

    static synchronized Job find(int id) {
        for (Job j : jobs) if (j.id == id) return j;
        return null;
    }

    static synchronized boolean busy() { return worker != null; }

    static synchronized Job active() {
        for (Job j : jobs) if ("download".equals(j.state) || "extract".equals(j.state)) return j;
        return null;
    }

    static synchronized void cancel(int id) {
        Job j = find(id);
        if (j == null) return;
        j.cancelled = true;
        if ("queued".equals(j.state)) { j.state = "cancelled"; j.message = L.t("Annulé", "Cancelled"); }
    }

    static synchronized void clearFinished() {
        for (int i = jobs.size() - 1; i >= 0; i--) {
            String s = jobs.get(i).state;
            if ("done".equals(s) || "error".equals(s) || "cancelled".equals(s)) jobs.remove(i);
        }
    }

    static synchronized boolean hasModJob(long fileId) {
        for (Job j : jobs) {
            if (j.fileId == fileId && ("queued".equals(j.state) || "download".equals(j.state) || "extract".equals(j.state))) return true;
        }
        return false;
    }

    static synchronized String toJson() {
        JSONArray a = new JSONArray();
        for (Job j : jobs) a.put(j.toJson());
        return a.toString();
    }
}
