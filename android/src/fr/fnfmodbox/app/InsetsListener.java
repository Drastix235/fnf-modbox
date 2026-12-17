package fr.fnfmodbox.app;

import android.graphics.Insets;
import android.view.View;
import android.view.WindowInsets;

/** Bord à bord (Android 15+) : barres système, encoche et clavier ne cachent plus l'interface. */
public class InsetsListener implements View.OnApplyWindowInsetsListener {
    @Override
    public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
        Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                | WindowInsets.Type.ime());
        v.setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
    }
}
