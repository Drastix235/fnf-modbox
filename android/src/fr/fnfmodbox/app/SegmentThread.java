package fr.fnfmodbox.app;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;

final class SegmentThread extends Thread {
    private final Segments s;
    SegmentThread(Segments s) { super("modbox-dl"); this.s = s; }

    @Override
    public void run() {
        byte[] buf = new byte[65536];
        long at;
        while ((at = s.take()) >= 0) {
            long end = Math.min(at + Segments.SIZE, s.total);
            int tries = 0;
            while (at < end && !s.stopped()) {
                try {
                    HttpURLConnection c = Net.open(s.url, at + "-" + (end - 1));
                    try (InputStream in = c.getInputStream()) {
                        int n;
                        while (at < end && !s.stopped() && (n = in.read(buf, 0, (int) Math.min(buf.length, end - at))) > 0) {
                            s.write(at, buf, n);
                            at += n;
                            tries = 0;
                        }
                    } finally {
                        c.disconnect();
                    }
                    if (at < end && !s.stopped()) throw new IOException(L.t("Connexion coupée", "Connection lost"));
                } catch (IOException e) {
                    // coupure réseau : on reprend au même octet, après 1, 2, 4, 8 puis 16 s
                    if (++tries > 5) { s.fail(e); return; }
                    for (int i = 0; i < (5 << tries) && !s.stopped(); i++) {
                        try { Thread.sleep(100); } catch (InterruptedException x) { return; }
                    }
                }
            }
        }
    }
}
