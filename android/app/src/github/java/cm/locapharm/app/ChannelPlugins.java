package cm.locapharm.app;

import com.getcapacitor.BridgeActivity;

/** Version distribuée sur GitHub : elle sait télécharger et installer sa propre mise à jour. */
final class ChannelPlugins {

    private ChannelPlugins() {}

    static void register(BridgeActivity activity) {
        activity.registerPlugin(ApkInstallerPlugin.class);
    }
}
