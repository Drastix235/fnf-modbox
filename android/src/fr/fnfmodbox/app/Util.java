package fr.fnfmodbox.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

public final class Util {
    private Util() {}

    static boolean hasStorage() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return JobManager.ctx.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    static String ext(String name) {
        int i = name.lastIndexOf('.');
        return i < 0 ? "" : name.substring(i + 1).toLowerCase().replaceAll("[^a-z0-9]", "");
    }

    /** Nom de dossier/fichier sûr, lisible. */
    static String safeName(String s) {
        String n = s.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "").trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.length() > 80) n = n.substring(0, 80).trim();
        return n;
    }

    static String relative(File top, File f) {
        String t = top.getPath(), p = f.getPath();
        return p.length() > t.length() ? p.substring(t.length() + 1).replace('\\', '/') : "";
    }

    static File findByExt(File dir, String ext, int depth) {
        File[] kids = dir.listFiles();
        if (kids == null || depth < 0) return null;
        for (File k : kids) if (k.isFile() && k.getName().toLowerCase().endsWith(ext)) return k;
        for (File k : kids) {
            if (k.isDirectory()) {
                File r = findByExt(k, ext, depth - 1);
                if (r != null) return r;
            }
        }
        return null;
    }

    static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteRecursive(k);
        f.delete();
    }

    static void copy(File src, File dst) throws IOException {
        dst.getParentFile().mkdirs();
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    static void copyDir(File src, File dst) throws IOException {
        if (src.isDirectory()) {
            dst.mkdirs();
            File[] kids = src.listFiles();
            if (kids != null) for (File k : kids) copyDir(k, new File(dst, k.getName()));
        } else {
            copy(src, dst);
        }
    }

    static String humanError(Throwable e) {
        String m = e.getMessage();
        if (e instanceof java.net.UnknownHostException) return "Pas de connexion Internet";
        if (e instanceof java.net.SocketTimeoutException) return "Connexion trop lente, réessaie";
        if (m != null && m.contains("ENOSPC")) return "Plus assez de place sur le téléphone";
        if (e instanceof OutOfMemoryError) return "Mémoire insuffisante pour ce fichier";
        return m == null ? e.getClass().getSimpleName() : m;
    }

    /** Ouvre l'installateur Android pour un APK de notre dossier apk/. */
    static void launchInstaller(File apk) {
        try {
            if (!JobManager.ctx.getPackageManager().canRequestPackageInstalls()) {
                Intent s = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + JobManager.ctx.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                JobManager.ctx.startActivity(s);
                return;
            }
            Uri uri = Uri.parse("content://" + ApkProvider.AUTH + "/" + Uri.encode(apk.getName()));
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            JobManager.ctx.startActivity(i);
        } catch (Exception ignored) {}
    }
}
