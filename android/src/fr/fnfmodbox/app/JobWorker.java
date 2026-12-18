package fr.fnfmodbox.app;

import java.io.File;

public class JobWorker extends Thread {
    JobWorker() { super("modbox-worker"); }

    @Override
    public void run() {
        Job j;
        while ((j = JobManager.next()) != null) {
            try {
                runMod(j);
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

    private void runMod(Job j) throws Exception {
        File cache = JobManager.ctx.getExternalCacheDir();
        if (cache == null) cache = JobManager.ctx.getCacheDir();
        String ext = Util.ext(j.fileName);
        if (!"apk".equals(ext) && !GameFolder.connected()) throw new Exception("Connecte d'abord le dossier du jeu (Réglages)");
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
            InstallResult r = ModInstaller.install(j, archive, new File(cache, "x-" + j.id));
            if (r.apk != null) {
                apkReady(j, r.apk);
            } else {
                j.state = "done";
                j.message = "Installé : " + r.summary + ". Ferme puis rouvre le jeu pour y jouer.";
                GameFolder.refresh();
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
