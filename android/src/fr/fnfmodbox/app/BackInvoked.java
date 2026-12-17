package fr.fnfmodbox.app;

import android.window.OnBackInvokedCallback;

/** Bouton / geste retour sur Android 13+ (onBackPressed n'est plus appelé à partir d'Android 16). */
public class BackInvoked implements OnBackInvokedCallback {
    private final MainActivity activity;
    BackInvoked(MainActivity a) { activity = a; }
    @Override public void onBackInvoked() { activity.handleBack(); }
}
