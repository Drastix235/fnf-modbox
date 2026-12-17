package fr.fnfmodbox.app;

public class ScreenOn implements Runnable {
    private final MainActivity activity;
    private final boolean on;
    ScreenOn(MainActivity a, boolean o) { activity = a; on = o; }
    @Override public void run() { activity.keepScreenOn(on); }
}
