package fr.fnfmodbox.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Dossier de données du jeu officiel. Android interdit l'accès direct à Android/data, mais le jeu
 * publie lui-même ce dossier (DocumentsProvider « me.funkin.fnf.docprovider ») : l'utilisateur
 * l'ouvre une fois dans le sélecteur du système et l'accès est gardé.
 */
public final class GameFolder {
    static final String AUTH = Engines.PKG + ".docprovider";
    static final int REQUEST = 41;
    /** Dernière liste connue : la page la lit sans attendre le jeu. */
    static volatile String installedJson = "[]";

    private GameFolder() {}

    static SharedPreferences prefs() { return JobManager.ctx.getSharedPreferences("modbox", Context.MODE_PRIVATE); }
    static ContentResolver cr() { return JobManager.ctx.getContentResolver(); }

    static Uri tree() {
        String s = prefs().getString("gameTree", "");
        if (s.isEmpty()) return null;
        for (UriPermission p : cr().getPersistedUriPermissions()) {
            if (p.getUri().toString().equals(s) && p.isWritePermission()) return p.getUri();
        }
        return null;
    }

    static boolean connected() { return tree() != null && !Engines.version().isEmpty(); }

    static void pick(Activity a) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        // Ouvre directement le dossier du jeu : il ne reste qu'à appuyer sur « Utiliser ce dossier ».
        File ext = JobManager.ctx.getExternalFilesDir(null);
        if (ext != null) {
            String id = ext.getPath().replace(JobManager.ctx.getPackageName(), Engines.PKG);
            i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildRootUri(AUTH, id));
        }
        a.startActivityForResult(i, REQUEST);
    }

    /** Renvoie un message d'erreur, ou null si le bon dossier a été choisi. */
    static String picked(Uri uri) {
        if (!AUTH.equals(uri.getAuthority())) {
            return L.t("Ce n'est pas le dossier du jeu : ouvre le menu ☰ et choisis « Friday Night Funkin' ».", "That's not the game's folder: open the ☰ menu and choose “Friday Night Funkin'”.");
        }
        try {
            cr().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException e) {
            return L.t("Accès refusé par Android, réessaie.", "Android denied access, try again.");
        }
        prefs().edit().putString("gameTree", uri.toString()).commit();
        return null;
    }

    // ---------- opérations sur les fichiers ----------

    /** nom -> { identifiant, "d" ou "f" } */
    static Map<String, String[]> list(Uri tree, String id) throws IOException {
        Map<String, String[]> out = new TreeMap<String, String[]>(String.CASE_INSENSITIVE_ORDER);
        Cursor c = cr().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, id),
                new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE}, null, null, null);
        if (c == null) throw new IOException(L.t("Le dossier du jeu ne répond pas", "The game's folder isn't responding"));
        try {
            int ci = c.getColumnIndexOrThrow(Document.COLUMN_DOCUMENT_ID), cn = c.getColumnIndexOrThrow(Document.COLUMN_DISPLAY_NAME),
                cm = c.getColumnIndexOrThrow(Document.COLUMN_MIME_TYPE);
            while (c.moveToNext()) {
                out.put(c.getString(cn), new String[]{c.getString(ci), Document.MIME_TYPE_DIR.equals(c.getString(cm)) ? "d" : "f"});
            }
        } finally {
            c.close();
        }
        return out;
    }

    static String create(Uri tree, String parent, String mime, String name) throws IOException {
        Uri u = DocumentsContract.createDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(tree, parent), mime, name);
        if (u == null) throw new IOException(L.t("Impossible de créer « ", "Couldn't create “") + name + L.t(" » dans le dossier du jeu", "” in the game's folder"));
        return DocumentsContract.getDocumentId(u);
    }

    /** Dossier « mods » (que l'utilisateur ait choisi la racine du jeu ou directement « mods »). */
    static String modsId(Uri tree, boolean create) throws IOException {
        String root = DocumentsContract.getTreeDocumentId(tree);
        if (root.endsWith("/mods")) return root;
        String[] m = list(tree, root).get("mods");
        if (m != null) return m[0];
        return create ? create(tree, root, Document.MIME_TYPE_DIR, "mods") : null;
    }

    static void delete(Uri tree, String id) throws IOException {
        if (!DocumentsContract.deleteDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(tree, id))) {
            throw new IOException(L.t("Suppression impossible", "Couldn't delete"));
        }
    }

    static int count(File f) {
        File[] kids = f.listFiles();
        if (kids == null) return 1;
        int n = 0;
        for (File k : kids) if (!skip(k)) n += count(k);
        return n;
    }

    private static boolean skip(File f) { return f.getName().equals("__MACOSX") || f.getName().startsWith("._") || f.getName().equals(".DS_Store"); }

    /** Copie un dossier de mod dans mods/. En cas d'échec, rien d'incomplet ne reste dans le jeu. */
    static void install(File src, String name, Job job) throws IOException {
        Uri tree = tree();
        if (tree == null) throw new IOException(L.t("Connecte d'abord le dossier du jeu (Réglages)", "First connect the game's folder (Settings)"));
        String mods = modsId(tree, true);
        String[] old = list(tree, mods).get(name);
        if (old != null) delete(tree, old[0]); // mise à jour : on remplace l'ancienne version
        job.total = count(src);
        job.done = 0;
        String dir = create(tree, mods, Document.MIME_TYPE_DIR, name);
        boolean ok = false;
        try {
            copyKids(tree, src, dir, job);
            ok = true;
        } finally {
            if (!ok) try { delete(tree, dir); } catch (Exception ignored) {}
        }
    }

    private static void copyKids(Uri tree, File src, String dir, Job job) throws IOException {
        java.util.Queue<Object[]> files = new java.util.concurrent.ConcurrentLinkedQueue<Object[]>();
        makeDirs(tree, src, dir, files, job);
        CopyThread[] threads = new CopyThread[3];
        for (int i = 0; i < threads.length; i++) { threads[i] = new CopyThread(tree, files, job); threads[i].start(); }
        Exception err = null;
        for (CopyThread t : threads) {
            try { t.join(); } catch (InterruptedException e) { files.clear(); err = e; }
            if (t.error != null) err = t.error;
        }
        if (err != null) throw new IOException(err.getMessage(), err);
    }

    /** Crée les dossiers et liste les fichiers à copier. */
    private static void makeDirs(Uri tree, File src, String dir, java.util.Queue<Object[]> files, Job job) throws IOException {
        File[] kids = src.listFiles();
        if (kids == null) return;
        for (File k : kids) {
            if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
            if (skip(k)) continue;
            if (k.isDirectory()) makeDirs(tree, k, create(tree, dir, Document.MIME_TYPE_DIR, k.getName()), files, job);
            else files.add(new Object[]{k, dir});
        }
    }

    static void copyFile(Uri tree, File src, String dir, byte[] buf) throws IOException {
        String id = create(tree, dir, "application/octet-stream", src.getName());
        try (InputStream in = new FileInputStream(src);
             OutputStream out = cr().openOutputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id), "w")) {
            if (out == null) throw new IOException(L.t("Écriture impossible : ", "Couldn't write: ") + src.getName());
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    static void deleteMod(String folder) throws IOException {
        Uri tree = tree();
        String mods = tree == null ? null : modsId(tree, false);
        if (mods == null) return;
        String[] m = list(tree, mods).get(folder);
        if (m != null) delete(tree, m[0]);
        prefs().edit().remove("mod:" + folder).apply();
    }

    /** Fiche mise de côté : le jeu ignore tout dossier sans _polymod_meta.json. */
    static final String META_OFF = ModInstaller.META + ".off";

    /**
     * Active ou désactive un mod en remettant ou en mettant de côté sa fiche (le dossier du jeu ne permet pas
     * de renommer). La copie est écrite avant de supprimer l'original : la fiche n'est jamais perdue.
     */
    static void setEnabled(String folder, boolean on) throws IOException {
        Uri tree = tree();
        String mods = tree == null ? null : modsId(tree, false);
        String[] m = mods == null ? null : list(tree, mods).get(folder);
        if (m == null) throw new IOException(L.t("Mod introuvable : ", "Mod not found: ") + folder);
        String fromName = on ? META_OFF : ModInstaller.META, toName = on ? ModInstaller.META : META_OFF;
        Map<String, String[]> kids = list(tree, m[0]);
        String[] from = kids.get(fromName), to = kids.get(toName);
        if (from == null) return; // déjà dans le bon état
        java.io.ByteArrayOutputStream data = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        try (InputStream in = cr().openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, from[0]))) {
            if (in == null) throw new IOException(L.t("Fiche du mod illisible", "Unreadable mod metadata"));
            while ((n = in.read(buf)) > 0) data.write(buf, 0, n);
        }
        if (to != null) delete(tree, to[0]);
        String id = create(tree, m[0], "application/octet-stream", toName);
        try (OutputStream out = cr().openOutputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id), "w")) {
            if (out == null) throw new IOException(L.t("Écriture impossible dans le dossier du jeu", "Couldn't write to the game's folder"));
            data.writeTo(out);
        }
        delete(tree, from[0]);
    }

    /** Relit la liste des mods (à appeler hors du fil d'affichage). Renvoie vrai si elle a changé. */
    static boolean refresh() {
        JSONArray a = new JSONArray();
        try {
            Uri tree = tree();
            String mods = tree == null || !connected() ? null : modsId(tree, false);
            if (mods != null) {
                for (Map.Entry<String, String[]> e : list(tree, mods).entrySet()) {
                    if (!"d".equals(e.getValue()[1]) || e.getKey().startsWith(".")) continue;
                    JSONObject o = new JSONObject().put("folder", e.getKey());
                    Map<String, String[]> kids = list(tree, e.getValue()[0]);
                    boolean on = kids.containsKey(ModInstaller.META);
                    o.put("on", on).put("toggle", on || kids.containsKey(META_OFF));
                    String info = prefs().getString("mod:" + e.getKey(), "");
                    if (!info.isEmpty()) o.put("info", new JSONObject(info));
                    a.put(o);
                }
            }
        } catch (Exception ignored) {}
        String s = a.toString();
        boolean changed = !s.equals(installedJson);
        installedJson = s;
        return changed;
    }
}
