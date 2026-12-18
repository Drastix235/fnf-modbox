package fr.fnfmodbox.app;

import com.github.junrar.Archive;
import com.github.junrar.exception.UnsupportedRarV5Exception;
import com.github.junrar.rarfile.FileHeader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Enumeration;
import java.util.List;
import org.apache.commons.compress.archivers.sevenz.SevenZArchiveEntry;
import org.apache.commons.compress.archivers.sevenz.SevenZFile;
import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipFile;
import java.io.RandomAccessFile;
import net.sf.sevenzipjbinding.IInArchive;
import net.sf.sevenzipjbinding.SevenZip;
import net.sf.sevenzipjbinding.SevenZipException;
import net.sf.sevenzipjbinding.impl.RandomAccessFileInStream;

/**
 * Décompresse .zip / .7z / .rar (RAR4 et RAR5) en refusant tout chemin qui sortirait du dossier.
 * 7z et rar passent par 7-Zip (natif) ; commons-compress et junrar servent de secours.
 */
public final class Extract {
    private Extract() {}

    private static Boolean sevenOk;

    static synchronized boolean sevenZipReady() {
        if (sevenOk != null) return sevenOk;
        try {
            System.loadLibrary("7-Zip-JBinding");
            SevenZip.initLoadedLibraries();
            sevenOk = true;
        } catch (Throwable t) {
            try {
                SevenZip.initSevenZipFromPlatformJAR(); // tests sur PC
                sevenOk = true;
            } catch (Throwable t2) {
                sevenOk = false;
            }
        }
        return sevenOk;
    }

    static void sevenZipNative(File archive, File dest, Job job) throws Exception {
        try (RandomAccessFile raf = new RandomAccessFile(archive, "r")) {
            IInArchive arch = SevenZip.openInArchive(null, new RandomAccessFileInStream(raf));
            SevenZipCallback cb = new SevenZipCallback(arch, dest, job);
            try {
                int n = arch.getNumberOfItems();
                int[] all = new int[n];
                for (int i = 0; i < n; i++) all[i] = i;
                arch.extract(all, false, cb);
            } catch (SevenZipException e) {
                if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
                throw new IOException(cb.error != null ? cb.error : "Erreur 7-Zip : " + e.getMessage());
            } finally {
                cb.closeCurrent();
                arch.close();
            }
        }
    }

    static void any(File archive, File dest, Job job) throws Exception {
        byte[] head = new byte[8];
        try (InputStream in = new FileInputStream(archive)) {
            int n = in.read(head);
            if (n < 4) throw new IOException(L.t("Fichier vide", "Empty file"));
        }
        if (head[0] == 'P' && head[1] == 'K') zip(archive, dest, job);
        else if (head[0] == '7' && head[1] == 'z' && (head[2] & 0xff) == 0xBC && (head[3] & 0xff) == 0xAF) {
            if (sevenZipReady()) sevenZipNative(archive, dest, job); else sevenZ(archive, dest, job);
        } else if (head[0] == 'R' && head[1] == 'a' && head[2] == 'r' && head[3] == '!') {
            if (sevenZipReady()) sevenZipNative(archive, dest, job); else rar(archive, dest, job);
        }
        else throw new IOException(L.t("Format d'archive non reconnu", "Unknown archive format"));
    }

    static File target(File dest, String name) throws IOException {
        String n = name.replace('\\', '/');
        while (n.startsWith("/")) n = n.substring(1);
        for (String part : n.split("/")) {
            if (part.equals("..")) throw new IOException(L.t("Chemin dangereux dans l'archive : ", "Unsafe path in the archive: ") + name);
        }
        File f = new File(dest, n);
        String root = dest.getCanonicalPath() + File.separator;
        if (!f.getCanonicalPath().startsWith(root)) throw new IOException(L.t("Chemin dangereux dans l'archive : ", "Unsafe path in the archive: ") + name);
        return f;
    }

    static void pipe(InputStream in, File out, Job job) throws IOException {
        out.getParentFile().mkdirs();
        try (OutputStream o = new FileOutputStream(out)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
                if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
                o.write(buf, 0, n);
            }
        }
    }

    static void zip(File archive, File dest, Job job) throws Exception {
        try (ZipFile z = new ZipFile(archive, "UTF8", true)) {
            int count = 0;
            for (Enumeration<ZipArchiveEntry> e = z.getEntries(); e.hasMoreElements(); e.nextElement()) count++;
            job.total = count;
            job.done = 0;
            Enumeration<ZipArchiveEntry> e = z.getEntriesInPhysicalOrder();
            while (e.hasMoreElements()) {
                ZipArchiveEntry en = e.nextElement();
                job.done++;
                File f = target(dest, en.getName());
                if (en.isDirectory()) { f.mkdirs(); continue; }
                if (!z.canReadEntryData(en)) throw new IOException(L.t("Compression non gérée dans ce .zip (", "Unsupported compression in this .zip (") + en.getName() + ")");
                try (InputStream in = z.getInputStream(en)) { pipe(in, f, job); }
            }
        }
    }

    static void sevenZ(File archive, File dest, Job job) throws Exception {
        try (SevenZFile z = new SevenZFile(archive)) {
            int count = 0;
            for (SevenZArchiveEntry en : z.getEntries()) count++;
            job.total = count;
            job.done = 0;
            SevenZArchiveEntry en;
            byte[] buf = new byte[65536];
            while ((en = z.getNextEntry()) != null) {
                job.done++;
                File f = target(dest, en.getName());
                if (en.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream o = new FileOutputStream(f)) {
                    if (en.hasStream()) {
                        int n;
                        while ((n = z.read(buf)) > 0) {
                            if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
                            o.write(buf, 0, n);
                        }
                    }
                }
            }
        }
    }

    static void rar(File archive, File dest, Job job) throws Exception {
        Archive a;
        try {
            a = new Archive(archive);
        } catch (UnsupportedRarV5Exception e) {
            throw new IOException(L.t("Ce mod est en RAR5, format pas encore géré par l'appli. Essaie un autre fichier du mod s'il y en a un.", "This mod uses RAR5, a format the app doesn't support yet. Try another file of the mod if there is one."));
        }
        try {
            List<FileHeader> hs = a.getFileHeaders();
            job.total = hs.size();
            job.done = 0;
            FileHeader h;
            while ((h = a.nextFileHeader()) != null) {
                job.done++;
                File f = target(dest, h.getFileName());
                if (h.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream o = new FileOutputStream(f)) {
                    if (job.cancelled) throw new IOException(L.t("Annulé", "Cancelled"));
                    a.extractFile(h, o);
                }
            }
        } finally {
            a.close();
        }
    }
}
