package fr.fnfmodbox.app;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.util.ArrayList;
import java.util.List;

/** Téléchargement d'un gros fichier en morceaux (4 à la fois), chacun repris là où il s'est arrêté si le réseau coupe. */
final class Segments {
    static final long SIZE = 8L << 20;
    static final int WORKERS = 4;
    final String url;
    final long total;
    final RandomAccessFile file;
    final Job job;
    private long next;
    private volatile IOException error;

    private Segments(String url, long total, RandomAccessFile file, Job job) { this.url = url; this.total = total; this.file = file; this.job = job; }

    /** Renvoie false si le serveur ne sait pas envoyer de morceaux ou si le fichier est petit. */
    static boolean download(String url, File dest, Job job) throws IOException {
        HttpURLConnection c;
        try { c = Net.open(url, "0-0"); } catch (IOException e) { return false; }
        String range = String.valueOf(c.getHeaderField("Content-Range")), real = c.getURL().toString();
        c.disconnect();
        long total;
        try { total = Long.parseLong(range.substring(range.lastIndexOf('/') + 1)); } catch (NumberFormatException e) { return false; }
        if (total <= SIZE) return false;
        job.total = total;
        job.done = 0;
        try (RandomAccessFile f = new RandomAccessFile(dest, "rw")) {
            f.setLength(total);
            Segments s = new Segments(real, total, f, job);
            List<Thread> threads = new ArrayList<Thread>();
            for (int i = 0; i < WORKERS; i++) { Thread t = new SegmentThread(s); threads.add(t); t.start(); }
            for (Thread t : threads) {
                try { t.join(); } catch (InterruptedException e) { s.fail(new IOException("Interrompu")); }
            }
            if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
            if (s.error != null) throw s.error;
            if (job.done != total) throw new IOException(L.t("Téléchargement incomplet, réessaie", "Incomplete download, try again"));
        }
        return true;
    }

    /** Début du prochain morceau à prendre, ou -1 s'il n'y en a plus. */
    synchronized long take() {
        if (stopped() || next >= total) return -1;
        long n = next;
        next += SIZE;
        return n;
    }

    synchronized void write(long at, byte[] buf, int n) throws IOException {
        file.seek(at);
        file.write(buf, 0, n);
        job.done += n;
    }

    boolean stopped() { return job.cancelled || error != null; }
    void fail(IOException e) { if (error == null) error = e; }
}
