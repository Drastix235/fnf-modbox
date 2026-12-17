package fr.fnfmodbox.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public final class Net {
    static final String UA = "FNF-ModBox/1.0 (Android)";

    private Net() {}

    /** Seuls GameBanana et GitHub sont joignables depuis la page. */
    static boolean allowed(String url) {
        try {
            URL u = new URL(url);
            if (!"https".equals(u.getProtocol())) return false;
            String h = u.getHost();
            return h.equals("gamebanana.com") || h.equals("api.github.com");
        } catch (Exception e) {
            return false;
        }
    }

    static HttpURLConnection open(String url) throws IOException {
        String cur = url;
        for (int i = 0; i < 8; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(cur).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("User-Agent", UA);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new IOException("Redirection sans adresse");
                cur = new URL(new URL(cur), loc).toString();
                if (!cur.startsWith("https://")) throw new IOException("Redirection non sécurisée refusée");
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new IOException("Erreur HTTP " + code);
            }
            return c;
        }
        throw new IOException("Trop de redirections");
    }

    static String getText(String url) throws IOException {
        if (!allowed(url)) throw new IOException("Adresse refusée");
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } finally {
            c.disconnect();
        }
    }

    /** Télécharge vers dest en mettant à jour la progression du job. */
    static void download(String url, File dest, Job job) throws IOException {
        HttpURLConnection c = open(url);
        try {
            long total = c.getContentLengthLong();
            if (total > 0) job.total = total;
            job.done = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (job.cancelled) throw new IOException("Annulé");
                    out.write(buf, 0, n);
                    job.done += n;
                }
            }
            if (job.total > 0 && job.done < job.total) throw new IOException("Téléchargement incomplet, réessaie");
        } finally {
            c.disconnect();
        }
    }
}
