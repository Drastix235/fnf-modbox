package fr.fnfmodbox.app;

/** Supprime éventuellement un mod puis relit la liste, sans bloquer l'affichage. */
public class RefreshTask implements Runnable {
    private final String delete;
    RefreshTask(String folderToDelete) { delete = folderToDelete; }

    static void start(String folderToDelete) { new Thread(new RefreshTask(folderToDelete), "modbox-mods").start(); }

    @Override
    public void run() {
        synchronized (GameFolder.class) {
            if (delete != null) try { GameFolder.deleteMod(delete); } catch (Exception ignored) {}
            boolean changed = GameFolder.refresh();
            MainActivity a = MainActivity.current;
            if (a != null && (changed || delete != null)) a.callJs("window.onModsChanged && onModsChanged()");
        }
    }
}
