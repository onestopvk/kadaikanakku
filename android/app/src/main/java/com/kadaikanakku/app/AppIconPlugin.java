package com.kadaikanakku.app;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.LinkedHashMap;
import java.util.Map;

@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    private static final Map<String, String> ICON_ALIASES = new LinkedHashMap<>();

    static {
        ICON_ALIASES.put("default", "com.kadaikanakku.app.MainActivityAliasDefault");
        ICON_ALIASES.put("emerald", "com.kadaikanakku.app.MainActivityAliasEmerald");
        ICON_ALIASES.put("amber", "com.kadaikanakku.app.MainActivityAliasAmber");
        ICON_ALIASES.put("indigo", "com.kadaikanakku.app.MainActivityAliasIndigo");
        ICON_ALIASES.put("rose", "com.kadaikanakku.app.MainActivityAliasRose");
        ICON_ALIASES.put("slate", "com.kadaikanakku.app.MainActivityAliasSlate");
    }

    @PluginMethod
    public void getIcon(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        String pkg = getContext().getPackageName();
        String activeKey = "default";

        for (Map.Entry<String, String> entry : ICON_ALIASES.entrySet()) {
            ComponentName cn = new ComponentName(pkg, entry.getValue());
            int state = pm.getComponentEnabledSetting(cn);
            if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                activeKey = entry.getKey();
                break;
            }
            if (
                "default".equals(entry.getKey()) &&
                state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
            ) {
                activeKey = "default";
            }
        }

        JSObject ret = new JSObject();
        ret.put("icon", activeKey);
        call.resolve(ret);
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String requested = call.getString("icon", "default");
        if (requested == null || !ICON_ALIASES.containsKey(requested)) {
            call.reject("Unsupported app icon key.");
            return;
        }

        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            String targetClass = ICON_ALIASES.get(requested);

            // Enable target alias first so launcher always sees at least one active entry
            pm.setComponentEnabledSetting(
                new ComponentName(pkg, targetClass),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            );

            // Disable all other aliases
            for (Map.Entry<String, String> entry : ICON_ALIASES.entrySet()) {
                if (!entry.getKey().equals(requested)) {
                    pm.setComponentEnabledSetting(
                        new ComponentName(pkg, entry.getValue()),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    );
                }
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("icon", requested);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to switch Android app icon: " + e.getMessage());
        }
    }
}
