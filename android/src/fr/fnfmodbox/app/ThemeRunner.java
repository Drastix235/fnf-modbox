package fr.fnfmodbox.app;

public class ThemeRunner implements Runnable {
    private final MainActivity activity;
    private final boolean dark;
    ThemeRunner(MainActivity a, boolean d) { activity = a; dark = d; }
    @Override public void run() { activity.applyTheme(dark); }
}
