package fr.fnfmodbox.app;

import java.io.File;
import java.util.Queue;

/** Copie des fichiers vers le dossier du jeu ; plusieurs à la fois car chaque création passe par l'appli du jeu. */
final class CopyThread extends Thread {
    final android.net.Uri tree;
    final Queue<Object[]> files; // { File source, String dossier de destination }
    final Job job;
    volatile Exception error;
    CopyThread(android.net.Uri tree, Queue<Object[]> files, Job job) { super("modbox-copy"); this.tree = tree; this.files = files; this.job = job; }

    @Override
    public void run() {
        byte[] buf = new byte[131072];
        Object[] f;
        while (error == null && (f = files.poll()) != null) {
            try {
                if (job.cancelled) throw new java.io.IOException(L.t("Annulé", "Cancelled"));
                GameFolder.copyFile(tree, (File) f[0], (String) f[1], buf);
                ((File) f[0]).delete(); // libère la place au fur et à mesure
                synchronized (job) { job.done++; }
            } catch (Exception e) {
                error = e;
                files.clear(); // les autres s'arrêtent aussi
            }
        }
    }
}
