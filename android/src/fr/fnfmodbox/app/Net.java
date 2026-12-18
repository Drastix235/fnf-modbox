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

    static HttpURLConnection open(String url) throws IOException { return open(url, null); }

    static HttpURLConnection open(String url, String range) throws IOException {
        String cur = url;
        for (int i = 0; i < 8; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(cur).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("User-Agent", UA);
            if (range != null) c.setRequestProperty("Range", "bytes=" + range);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new IOException(L.t("Redirection sans adresse", "Redirect without an address"));
                cur = new URL(new URL(cur), loc).toString();
                if (!cur.startsWith("https://")) throw new IOException(L.t("Redirection non sécurisée refusée", "Insecure redirect refused"));
                continue;
            }
            if (code != (range == null ? 200 : 206)) {
                c.disconnect();
                throw new IOException("Erreur HTTP " + code);
            }
            return c;
        }
        throw new IOException(L.t("Trop de redirections", "Too many redirects"));
    }

    static String getText(String url) throws IOException {
        if (!allowed(url)) throw new IOException(L.t("Adresse refusée", "Address refused"));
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

    /** Morceau d'un fichier : « taille totale|contenu en base64 » (4 Mo au plus). */
    static String getRange(String url, String range) throws IOException {
        if (!range.matches("\\d*-\\d*")) throw new IOException(L.t("Plage invalide", "Invalid range"));
        HttpURLConnection c = open(url, range);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 4 << 20) throw new IOException(L.t("Morceau trop gros", "Chunk too big"));
            }
            String cr = String.valueOf(c.getHeaderField("Content-Range"));
            return cr.substring(cr.lastIndexOf('/') + 1) + "|"
                    + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
        } finally {
            c.disconnect();
        }
    }

    /** Télécharge vers dest en mettant à jour la progression du job. */
    static void download(String url, File dest, Job job) throws IOException {
        if (Segments.download(url, dest, job)) return;
        HttpURLConnection c = open(url);
        try {
            long total = c.getContentLengthLong();
            if (total > 0) job.total = total;
            job.done = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
                    out.write(buf, 0, n);
                    job.done += n;
                }
            }
            if (job.total > 0 && job.done < job.total) throw new IOException(L.t("Téléchargement incomplet, réessaie", "Incomplete download, try again"));
        } finally {
            c.disconnect();
        }
    }
}
