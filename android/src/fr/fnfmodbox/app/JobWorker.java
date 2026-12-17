package fr.fnfmodbox.app;

import java.io.File;
import org.json.JSONArray;
import org.json.JSONObject;

public class JobWorker extends Thread {
    JobWorker() { super("modbox-worker"); }

    @Override
    public void run() {
        Job j;
        while ((j = JobManager.next()) != null) {
            try {
                if ("engine".equals(j.kind)) runEngine(j);
                else runMod(j);
            } catch (Throwable e) {
                if (j.cancelled) { j.state = "cancelled"; j.message = "Annulé"; }
                else { j.state = "error"; j.message = Util.humanError(e); }
            }
            DownloadService.refresh();
        }
    }

    static File apkDir() {
        File d = new File(JobManager.ctx.getExternalFilesDir(null), "apk");
        d.mkdirs();
        return d;
    }

    private void runEngine(Job j) throws Exception {
        EngineDef e = Engines.get(j.engineId);
        j.state = "download";
        j.message = "Recherche de la dernière version…";
        JSONObject rel = new JSONObject(Net.getText("https://api.github.com/repos/" + e.repo + "/releases/latest"));
        JSONArray assets = rel.getJSONArray("assets");
        String url = null, name = null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject a = assets.getJSONObject(i);
            String n = a.getString("name");
            if (n.toLowerCase().endsWith(".apk")) { url = a.getString("browser_download_url"); name = n; j.total = a.optLong("size", -1); }
        }
        if (url == null) throw new Exception("Aucun APK Android dans la dernière version du moteur");
        File dest = new File(apkDir(), Util.safeName(name));
        if (!(dest.exists() && dest.length() == j.total)) {
            j.message = "Téléchargement de " + e.label + " " + rel.optString("tag_name");
            File part = new File(dest.getPath() + ".part");
            Net.download(url, part, j);
            dest.delete();
            if (!part.renameTo(dest)) throw new Exception("Impossible d'enregistrer l'APK");
        }
        apkReady(j, dest);
    }

    private void runMod(Job j) throws Exception {
        if ("mod".equals(j.kind) && !Util.hasStorage()) {
            throw new Exception("Autorise d'abord l'accès aux fichiers (onglet Réglages)");
        }
        File cache = JobManager.ctx.getExternalCacheDir();
        if (cache == null) cache = JobManager.ctx.getCacheDir();
        String ext = Util.ext(j.fileName);
        File archive = new File(cache, "dl-" + j.fileId + "." + (ext.isEmpty() ? "bin" : ext));
        j.state = "download";
        j.message = "Téléchargement depuis GameBanana";
        try {
            Net.download("https://gamebanana.com/dl/" + j.fileId, archive, j);
            if ("apk".equals(ext)) {
                File dest = new File(apkDir(), Util.safeName(j.fileName));
                dest.delete();
                if (!archive.renameTo(dest)) Util.copy(archive, dest);
                apkReady(j, dest);
                return;
            }
            j.state = "extract";
            j.message = "Décompression…";
            j.done = 0; j.total = -1;
            InstallResult r = ModInstaller.install(j, archive, Engines.modsDir(j.engineId));
            if (r.apk != null) {
                apkReady(j, r.apk);
            } else {
                j.state = "done";
                j.message = "Installé dans " + Engines.get(j.engineId).label + " : " + r.summary;
            }
        } finally {
            archive.delete();
        }
    }

    private void apkReady(Job j, File apk) {
        j.apkPath = apk.getPath();
        j.state = "apk";
        j.message = "APK prêt : appuie sur « Installer l'APK »";
        Util.launchInstaller(apk);
    }
}
