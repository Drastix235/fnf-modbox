package fr.fnfmodbox.app;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONObject;

/**
 * Décompresse l'archive d'un mod puis trouve le ou les vrais dossiers de mod dedans
 * (peu importe comment l'auteur l'a rangé) et les place dans mods/ du moteur.
 */
public final class ModInstaller {
    static final Set<String> MARKERS = new HashSet<String>(Arrays.asList(
            "data", "songs", "images", "characters", "weeks", "stages", "scripts", "music", "sounds",
            "shaders", "videos", "custom_events", "custom_notetypes", "fonts", "portraits", "dialogue"));

    private ModInstaller() {}

    static InstallResult install(Job job, File archive, File modsDir) throws Exception {
        if (modsDir == null) throw new Exception("Aucun dossier de mods choisi");
        File base = modsDir.getParentFile();
        if (!modsDir.isDirectory() && !modsDir.mkdirs()) {
            throw new Exception("Impossible de créer " + modsDir + " (accès aux fichiers autorisé ?)");
        }
        File tmp = new File(base, ".modbox-tmp/" + job.id);
        Util.deleteRecursive(tmp);
        tmp.mkdirs();
        try {
            Extract.any(archive, tmp, job);
            job.message = "Installation…";

            boolean hasExe = Util.findByExt(tmp, ".exe", 8) != null;
            List<File> roots = new ArrayList<File>();
            findRoots(tmp, tmp, 0, hasExe, 3, roots);
            // petits mods (ex. pack de skins avec seulement images/) : on accepte un seul dossier typique
            if (roots.isEmpty() && !hasExe) findRoots(tmp, tmp, 0, false, 1, roots);

            InstallResult r = new InstallResult();
            if (roots.isEmpty()) {
                File apk = Util.findByExt(tmp, ".apk", 6);
                if (apk != null) {
                    File dest = new File(JobWorker.apkDir(), Util.safeName(apk.getName()));
                    dest.delete();
                    if (!apk.renameTo(dest)) Util.copy(apk, dest);
                    r.apk = dest;
                    return r;
                }
                if (hasExe) throw new Exception("Ce fichier est un jeu PC (.exe), pas un dossier de mod : il ne marche pas sur Android.");
                throw new Exception("Aucun dossier de mod reconnu dans l'archive.");
            }

            StringBuilder names = new StringBuilder();
            for (File root : roots) {
                String name = root.equals(tmp) || root.getName().equalsIgnoreCase("mods")
                        ? Util.safeName(job.title) : root.getName();
                if (name.isEmpty() || name.startsWith(".")) name = "mod-" + job.modId;
                File target = new File(modsDir, name);
                Util.deleteRecursive(target); // mise à jour : on remplace l'ancienne version
                if (!root.renameTo(target)) {
                    Util.copyDir(root, target);
                }
                writeInfo(target, job);
                if (names.length() > 0) names.append(", ");
                names.append(name);
            }
            r.summary = names.toString();
            return r;
        } finally {
            Util.deleteRecursive(tmp);
            File parent = tmp.getParentFile();
            String[] left = parent.list();
            if (left != null && left.length == 0) parent.delete();
        }
    }

    static int score(File dir) {
        String[] kids = dir.list();
        if (kids == null) return 0;
        int n = 0;
        for (String k : kids) {
            String l = k.toLowerCase();
            if (l.equals("pack.json")) n += 3;
            else if (l.equals("weeks") || l.equals("songs")) n += 2;
            else if (MARKERS.contains(l) && new File(dir, k).isDirectory()) n++;
        }
        return n;
    }

    /** Un dossier de mod = celui qui contient pack.json, ou plusieurs dossiers typiques (data, songs, images…). */
    static void findRoots(File top, File dir, int depth, boolean hasExe, int min, List<File> out) {
        if (depth > 6) return;
        String name = dir.getName().toLowerCase();
        if (name.equals("__macosx")) return;
        boolean underAssets = hasExe && Util.relative(top, dir).toLowerCase().matches("(^|.*/)assets(/.*|$)");
        if (!underAssets && score(dir) >= min) {
            out.add(dir);
            return;
        }
        File[] kids = dir.listFiles();
        if (kids == null) return;
        Arrays.sort(kids);
        for (File k : kids) if (k.isDirectory()) findRoots(top, k, depth + 1, hasExe, min, out);
    }

    static void writeInfo(File dir, Job job) {
        try (FileOutputStream o = new FileOutputStream(new File(dir, ".modbox.json"))) {
            JSONObject info = new JSONObject();
            info.put("modId", job.modId).put("fileId", job.fileId).put("title", job.title)
                .put("image", job.image).put("installed", System.currentTimeMillis());
            o.write(info.toString().getBytes("UTF-8"));
        } catch (Exception ignored) {}
    }
}
