package fr.fnfmodbox.app;

import java.util.Locale;

/** Textes : français si le téléphone est en français, anglais sinon (même règle que app.js). */
final class L {
    private L() {}

    static String t(String fr, String en) { return "fr".equals(Locale.getDefault().getLanguage()) ? fr : en; }
}
