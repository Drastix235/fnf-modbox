package fr.fnfmodbox.app;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Environment;
import java.io.File;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Moteurs FNF Android connus. Les ports « FunkinPortingMobile » rangent les mods dans
 * /storage/emulated/0/.<file>/mods (cf. StorageSystem.getDirectory() de leur code source).
 */
public final class Engines {
    static final EngineDef[] ALL = {
        new EngineDef("psych073", "Psych Engine 0.7.3", "com.shadowmario.psychengine073", ".PsychMobile0.7.3",
                "FunkinPortingMobile/Psych-Engine-0.7.3-Mobile",
                "Recommandé : la grande majorité des mods Psych de GameBanana sont faits pour la 0.7.x."),
        new EngineDef("psych104", "Psych Engine 1.0.4", "com.shadowmario.psychengine", ".PsychMobile1.0.4",
                "FunkinPortingMobile/Psych-Engine-1.0.4-Mobile",
                "Version récente (bêta mobile). Pour les mods marqués « Psych 1.0 »."),
    };

    private Engines() {}

    static EngineDef get(String id) {
        for (EngineDef d : ALL) if (d.id.equals(id)) return d;
        if ("custom".equals(id)) return new EngineDef("custom", "Dossier perso", "", "", "", "");
        return ALL[0];
    }

    static File modsDir(String id) {
        if ("custom".equals(id)) {
            String p = JobManager.ctx.getSharedPreferences("modbox", Context.MODE_PRIVATE).getString("customDir", "");
            if (p.isEmpty()) return null;
            return new File(p);
        }
        return new File(new File(Environment.getExternalStorageDirectory(), get(id).dir), "mods");
    }

    static boolean installed(String pkg) {
        if (pkg.isEmpty()) return false;
        try {
            JobManager.ctx.getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static String toJson() {
        JSONArray a = new JSONArray();
        try {
            for (EngineDef d : ALL) {
                File m = modsDir(d.id);
                a.put(new JSONObject().put("id", d.id).put("label", d.label).put("note", d.note)
                        .put("installed", installed(d.pkg)).put("mods", m.getPath())
                        .put("ready", m.isDirectory()));
            }
            File c = modsDir("custom");
            if (c != null) {
                a.put(new JSONObject().put("id", "custom").put("label", "Dossier perso").put("note", "")
                        .put("installed", true).put("mods", c.getPath()).put("ready", c.isDirectory()));
            }
        } catch (Exception ignored) {}
        return a.toString();
    }
}
