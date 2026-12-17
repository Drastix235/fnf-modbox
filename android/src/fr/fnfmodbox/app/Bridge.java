package fr.fnfmodbox.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONObject;

/** Ce que la page (assets/web) peut demander au téléphone. */
public class Bridge {
    private final MainActivity activity;
    Bridge(MainActivity a) { activity = a; }

    @JavascriptInterface
    public void get(String url, int cb) {
        new Thread(new HttpGetTask(activity, url, cb), "modbox-http").start();
    }

    @JavascriptInterface
    public boolean hasStorage() { return Util.hasStorage(); }

    @JavascriptInterface
    public void requestStorage() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                try {
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            Uri.parse("package:" + activity.getPackageName())));
                } catch (Exception e) {
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
                }
            } else {
                activity.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE,
                        Manifest.permission.READ_EXTERNAL_STORAGE}, 2);
            }
        } catch (Exception ignored) {}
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
    public int installEngine(String engineId) {
        askNotifications();
        Job j = new Job();
        j.kind = "engine";
        j.engineId = engineId;
        j.title = Engines.get(engineId).label + " (Android)";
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

    /** Mods présents dans le dossier mods/ du moteur (installés par l'appli ou à la main). */
    @JavascriptInterface
    public String installed(String engineId) {
        JSONArray a = new JSONArray();
        File dir = Engines.modsDir(engineId);
        if (dir == null) return a.toString();
        File[] kids = dir.listFiles();
        if (kids == null) return a.toString();
        Arrays.sort(kids);
        for (File k : kids) {
            if (!k.isDirectory() || k.getName().startsWith(".")) continue;
            try {
                JSONObject o = new JSONObject().put("folder", k.getName());
                File info = new File(k, ".modbox.json");
                if (info.isFile()) o.put("info", new JSONObject(read(info)));
                a.put(o);
            } catch (Exception ignored) {}
        }
        return a.toString();
    }

    @JavascriptInterface
    public boolean deleteMod(String engineId, String folder) {
        File dir = Engines.modsDir(engineId);
        if (dir == null || folder.isEmpty() || folder.contains("/") || folder.contains("\\") || folder.startsWith(".")) return false;
        File f = new File(dir, folder);
        if (!f.isDirectory()) return false;
        Util.deleteRecursive(f);
        return !f.exists();
    }

    @JavascriptInterface
    public boolean launchEngine(String engineId) {
        try {
            Intent i = activity.getPackageManager().getLaunchIntentForPackage(Engines.get(engineId).pkg);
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

    static String read(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return o.toString("UTF-8");
        }
    }
}
