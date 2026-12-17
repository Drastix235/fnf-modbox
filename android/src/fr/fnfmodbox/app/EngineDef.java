package fr.fnfmodbox.app;

public class EngineDef {
    final String id, label, pkg, dir, repo, note;
    EngineDef(String id, String label, String pkg, String dir, String repo, String note) {
        this.id = id; this.label = label; this.pkg = pkg; this.dir = dir; this.repo = repo; this.note = note;
    }
}
