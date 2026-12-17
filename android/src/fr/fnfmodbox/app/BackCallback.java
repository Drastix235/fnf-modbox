package fr.fnfmodbox.app;

import android.webkit.ValueCallback;

public class BackCallback implements ValueCallback<String> {
    private final MainActivity activity;
    BackCallback(MainActivity a) { activity = a; }
    @Override
    public void onReceiveValue(String handled) {
        if (!"\"true\"".equals(handled)) activity.finish();
    }
}
