package fr.fnfmodbox.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import java.io.File;

/** Ce que la page (assets/web) peut demander au téléphone. */
public class Bridge {
    private final MainActivity activity;
    Bridge(MainActivity a) { activity = a; }

    @JavascriptInterface
    public void get(String url, int cb) {
        new Thread(new HttpGetTask(activity, url, cb), "modbox-http").start();
    }

    @JavascriptInterface
    public void getRange(String fileId, String range, int cb) {
        new Thread(new HttpRangeTask(activity, Long.parseLong(fileId), range, cb), "modbox-range").start();
    }

    /** Vrai si le dossier du jeu est connecté. */
    @JavascriptInterface
    public boolean hasStorage() { return GameFolder.connected(); }

    @JavascriptInterface
    public void requestStorage() {
        try { GameFolder.pick(activity); } catch (Exception ignored) {}
    }

    @JavascriptInterface
    public boolean canInstallApks() { return activity.getPackageManager().canRequestPackageInstalls(); }

    @JavascriptInterface
    public void requestApkInstall() {
        try {
            activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName())));
        } catch (Exception ignored) {}
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3);
        }
    }

    @JavascriptInterface
    public String engines() { return Engines.toJson(); }

    @JavascriptInterface
    public String getPref(String k) {
        return activity.getSharedPreferences("modbox", Context.MODE_PRIVATE).getString(k, "");
    }

    @JavascriptInterface
    public void setPref(String k, String v) {
        activity.getSharedPreferences("modbox", Context.MODE_PRIVATE).edit().putString(k, v).apply();
    }

    @JavascriptInterface
    public int installMod(long modId, long fileId, String fileName, String title, String image, String engineId) {
        if (JobManager.hasModJob(fileId)) return 0;
        askNotifications();
        Job j = new Job();
        j.kind = "mod";
        j.modId = modId; j.fileId = fileId; j.fileName = fileName;
        j.title = title; j.image = image; j.engineId = engineId;
        return JobManager.add(j).id;
    }

    @JavascriptInterface
    public String jobs() { return JobManager.toJson(); }

    @JavascriptInterface
    public void cancel(int id) { JobManager.cancel(id); }

    @JavascriptInterface
    public void clearFinished() { JobManager.clearFinished(); }

    @JavascriptInterface
    public void openApk(int id) {
        Job j = JobManager.find(id);
        if (j != null && !j.apkPath.isEmpty()) Util.launchInstaller(new File(j.apkPath));
    }

    @JavascriptInterface
    public void keepScreenOn(boolean on) { activity.runOnUiThread(new ScreenOn(activity, on)); }

    /** Mods présents dans le dossier mods/ du jeu (installés par l'appli ou à la main). */
    @JavascriptInterface
    public String installed(String engineId) { return GameFolder.installedJson; }

    @JavascriptInterface
    public boolean deleteMod(String engineId, String folder) {
        if (folder.isEmpty() || folder.contains("/") || folder.contains("\\") || folder.startsWith(".")) return false;
        RefreshTask.start(RefreshTask.DELETE, new org.json.JSONArray().put(folder));
        return true;
    }

    /** Coche ou décoche des mods (foldersJson : liste de dossiers de mods/). */
    @JavascriptInterface
    public void setModsEnabled(String foldersJson, boolean on) {
        try {
            RefreshTask.start(on ? RefreshTask.ENABLE : RefreshTask.DISABLE, new org.json.JSONArray(foldersJson));
        } catch (org.json.JSONException ignored) {}
    }

    @JavascriptInterface
    public boolean launchEngine(String engineId) {
        try {
            Intent i = activity.getPackageManager().getLaunchIntentForPackage(Engines.PKG);
            if (i == null) return false;
            activity.startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void openUrl(String url) {
        if (!url.startsWith("https://")) return;
        try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
    }

    /** Langue du téléphone (« fr », « en »…). */
    @JavascriptInterface
    public String lang() { return java.util.Locale.getDefault().getLanguage(); }

    @JavascriptInterface
    public String platform() { return "android"; }

    @JavascriptInterface
    public void setTheme(boolean dark) { activity.runOnUiThread(new ThemeRunner(activity, dark)); }

    @JavascriptInterface
    public String appVersion() {
        try { return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName; }
        catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public String freeSpace() {
        long f = android.os.Environment.getExternalStorageDirectory().getUsableSpace();
        return String.valueOf(f);
    }
}
