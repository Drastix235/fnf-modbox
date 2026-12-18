package fr.fnfmodbox.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Décompresse l'archive d'un mod, trouve le ou les dossiers de mod du jeu officiel dedans
 * (ceux qui contiennent _polymod_meta.json) et les copie dans le dossier mods/ du jeu.
 */
public final class ModInstaller {
    static final String META = "_polymod_meta.json";
    private static final Pattern API = Pattern.compile("\"api_version\"\\s*:\\s*\"\\s*v?(\\d+)\\.(\\d+)");

    private ModInstaller() {}

    static InstallResult install(Job job, File archive, File tmp) throws Exception {
        Util.deleteRecursive(tmp);
        tmp.mkdirs();
        try {
            Extract.any(archive, tmp, job);
            archive.delete(); // plus besoin : libère la place avant la copie
            List<File> roots = new ArrayList<File>();
            findRoots(tmp, 0, roots);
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
                if (Util.findByExt(tmp, ".exe", 8) != null) throw new Exception(L.t("Ce fichier est un jeu PC (.exe) : il ne marche pas sur Android.", "This file is a PC game (.exe): it doesn't work on Android."));
                throw new Exception(L.t("Ce mod n'est pas fait pour le jeu officiel (pas de ", "This mod isn't made for the official game (no ") + META + ").");
            }
            for (File root : roots) checkVersion(root);
            job.message = L.t("Copie dans le jeu…", "Copying into the game…");
            StringBuilder names = new StringBuilder();
            for (File root : roots) {
                String name = root.equals(tmp) || root.getName().equalsIgnoreCase("mods")
                        ? Util.safeName(job.title) : root.getName();
                if (name.isEmpty() || name.startsWith(".")) name = "mod-" + job.modId;
                GameFolder.install(root, name, job);
                GameFolder.prefs().edit().putString("mod:" + name, new JSONObject().put("modId", job.modId)
                        .put("fileId", job.fileId).put("title", job.title).put("image", job.image)
                        .put("installed", System.currentTimeMillis()).toString()).apply();
                if (names.length() > 0) names.append(", ");
                names.append(name);
            }
            r.summary = names.toString();
            return r;
        } finally {
            Util.deleteRecursive(tmp);
        }
    }

    static void findRoots(File dir, int depth, List<File> out) {
        if (depth > 6 || dir.getName().equals("__MACOSX")) return;
        if (new File(dir, META).isFile()) { out.add(dir); return; }
        File[] kids = dir.listFiles();
        if (kids == null) return;
        Arrays.sort(kids);
        for (File k : kids) if (k.isDirectory()) findRoots(k, depth + 1, out);
    }

    /** Même règle que le jeu : la 0.8 n'accepte que les mods 0.8, et aucun jeu n'accepte un mod plus récent que lui. */
    static void checkVersion(File root) throws Exception {
        Matcher game = Pattern.compile("(\\d+)\\.(\\d+)").matcher(Engines.version());
        Matcher mod = API.matcher(read(new File(root, META)));
        if (!game.find() || !mod.find()) return;
        String g = game.group(1) + "." + game.group(2), m = mod.group(1) + "." + mod.group(2);
        int gn = Integer.parseInt(game.group(1)) * 1000 + Integer.parseInt(game.group(2));
        int mn = Integer.parseInt(mod.group(1)) * 1000 + Integer.parseInt(mod.group(2));
        if (gn == 8 ? mn != 8 : mn > gn) throw new Exception(L.t("Ce mod est fait pour la version ", "This mod is made for version ") + m + L.t(" du jeu, et tu as la ", " of the game, and you have ") + g + L.t(" : le jeu le refuserait.", ": the game would reject it."));
    }

    static String read(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return o.toString("UTF-8");
        }
    }
}
