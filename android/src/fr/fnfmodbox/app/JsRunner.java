package fr.fnfmodbox.app;

public class JsRunner implements Runnable {
    private final MainActivity activity;
    private final String script;
    JsRunner(MainActivity a, String s) { activity = a; script = s; }
    @Override
    public void run() {
        if (activity.web != null && !activity.isDestroyed()) activity.web.evaluateJavascript(script, null);
    }
}
