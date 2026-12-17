package fr.fnfmodbox.app;

import android.content.DialogInterface;
import android.webkit.JsResult;

public class DialogResult implements DialogInterface.OnClickListener, DialogInterface.OnCancelListener {
    private final JsResult result;
    DialogResult(JsResult r) { result = r; }
    @Override public void onClick(DialogInterface d, int which) {
        if (which == DialogInterface.BUTTON_POSITIVE) result.confirm(); else result.cancel();
    }
    @Override public void onCancel(DialogInterface d) { result.cancel(); }
}
