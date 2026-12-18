package fr.fnfmodbox.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/** Garde l'appli en vie pendant les gros téléchargements et affiche la progression. */
public class DownloadService extends Service implements Runnable {
    static final String CH = "downloads";
    static DownloadService instance;
    private Handler handler;
    private PowerManager.WakeLock wake;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CH, L.t("Téléchargements", "Downloads"), NotificationManager.IMPORTANCE_LOW));
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "modbox:dl");
        wake.acquire(3 * 60 * 60 * 1000L);
        handler = new Handler(Looper.getMainLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(1, build());
        handler.removeCallbacks(this);
        handler.postDelayed(this, 1000);
        return START_NOT_STICKY;
    }

    Notification build() {
        Job j = JobManager.active();
        Notification.Builder b = new Notification.Builder(this, CH)
                .setSmallIcon(R.drawable.ic_notif)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
                        PendingIntent.FLAG_IMMUTABLE));
        if (j == null) {
            b.setContentTitle("FNF ModBox").setContentText(L.t("Préparation…", "Preparing…")).setProgress(0, 0, true);
        } else {
            b.setContentTitle(j.title).setContentText(j.message);
            if (j.total > 0) b.setProgress(1000, (int) (j.done * 1000 / j.total), false);
            else b.setProgress(0, 0, true);
        }
        return b.build();
    }

    /** Rafraîchit la notification chaque seconde tant que des jobs tournent. */
    @Override
    public void run() {
        ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(1, build());
        handler.postDelayed(this, 1000);
    }

    static void refresh() {}

    /** Android 15+ : un service « dataSync » est limité à 6 h par jour ; on s'arrête proprement. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        Job j = JobManager.active();
        if (j != null) JobManager.cancel(j.id);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(this);
        if (wake != null && wake.isHeld()) wake.release();
        instance = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
