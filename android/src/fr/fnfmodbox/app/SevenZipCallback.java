package fr.fnfmodbox.app;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import net.sf.sevenzipjbinding.ExtractAskMode;
import net.sf.sevenzipjbinding.ExtractOperationResult;
import net.sf.sevenzipjbinding.IArchiveExtractCallback;
import net.sf.sevenzipjbinding.IInArchive;
import net.sf.sevenzipjbinding.ISequentialOutStream;
import net.sf.sevenzipjbinding.PropID;
import net.sf.sevenzipjbinding.SevenZipException;

/**
 * Extraction 7-Zip en un seul passage (rapide même pour les archives « solides »).
 * Sert aussi de flux de sortie pour l'élément en cours.
 */
public class SevenZipCallback implements IArchiveExtractCallback, ISequentialOutStream {
    private final IInArchive archive;
    private final File dest;
    private final Job job;
    private FileOutputStream out;
    private String current = "";
    String error;

    SevenZipCallback(IInArchive archive, File dest, Job job) {
        this.archive = archive;
        this.dest = dest;
        this.job = job;
    }

    @Override
    public ISequentialOutStream getStream(int index, ExtractAskMode mode) throws SevenZipException {
        closeCurrent();
        if (mode != ExtractAskMode.EXTRACT) return null;
        try {
            Object folder = archive.getProperty(index, PropID.IS_FOLDER);
            Object path = archive.getProperty(index, PropID.PATH);
            current = path == null ? "" : path.toString();
            if (current.isEmpty()) return null;
            File f = Extract.target(dest, current);
            if (Boolean.TRUE.equals(folder)) {
                f.mkdirs();
                return null;
            }
            f.getParentFile().mkdirs();
            out = new FileOutputStream(f);
            return this;
        } catch (IOException e) {
            error = e.getMessage();
            throw new SevenZipException(e.getMessage());
        }
    }

    @Override
    public int write(byte[] data) throws SevenZipException {
        if (job.cancelled) throw new SevenZipException(L.t("Annulé", "Cancelled"));
        try {
            out.write(data);
        } catch (IOException e) {
            error = e.getMessage();
            throw new SevenZipException(e.getMessage());
        }
        return data.length;
    }

    @Override public void prepareOperation(ExtractAskMode mode) {}

    @Override
    public void setOperationResult(ExtractOperationResult result) throws SevenZipException {
        closeCurrent();
        if (result != ExtractOperationResult.OK) {
            error = result == ExtractOperationResult.UNSUPPORTEDMETHOD
                    ? L.t("Méthode de compression non gérée", "Unsupported compression method")
                    : L.t("Archive abîmée ou protégée par mot de passe (", "Archive damaged or password-protected (") + result + L.t(") sur « ", ") at “") + current + L.t(" »", "”");
            throw new SevenZipException(error);
        }
    }

    @Override public void setTotal(long total) { job.total = total; }
    @Override public void setCompleted(long complete) { job.done = complete; }

    void closeCurrent() {
        if (out != null) {
            try { out.close(); } catch (IOException ignored) {}
            out = null;
        }
    }
}
