package cm.locapharm.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.Arrays;
import java.util.List;

/**
 * Abonnement aux thèmes de notifications (Firebase Cloud Messaging). Rien n'est enregistré chez Google tant que
 * l'utilisateur n'a pas accepté : l'enregistrement automatique est coupé dans le manifeste.
 */
@CapacitorPlugin(name = "PushTopics")
public class PushTopicsPlugin extends Plugin {

    static final String KIND = "kind";
    static final String CHANNEL_INFO = "infos";
    static final String CHANNEL_VERSION = "version";
    private static final List<String> TOPICS = Arrays.asList("version-android", "infos-fr", "infos-en");
    private static final List<String> KINDS = Arrays.asList("version", "info");

    @Override
    public void load() {
        report(getActivity().getIntent());
    }

    /** Faux si l'application a été compilée sans google-services.json. */
    private boolean ready() {
        return !FirebaseApp.getApps(getContext()).isEmpty();
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", ready());
        call.resolve(r);
    }

    /** Abonne à `topics` et désabonne de `remove`. Firebase garde la demande et la renvoie si le réseau manque. */
    @PluginMethod
    public void setTopics(PluginCall call) {
        if (!ready()) {
            call.unavailable("Firebase non configuré");
            return;
        }
        List<String> wanted;
        List<String> removed;
        try {
            wanted = call.getArray("topics").toList();
            removed = call.getArray("remove").toList();
        } catch (Exception e) {
            call.reject("INVALID_REQUEST");
            return;
        }
        if (!TOPICS.containsAll(wanted) || !TOPICS.containsAll(removed)) {
            call.reject("INVALID_REQUEST");
            return;
        }
        createChannels(call.getString("infoName", "Informations"), call.getString("versionName", "Nouvelle version"));
        FirebaseMessaging fcm = FirebaseMessaging.getInstance();
        fcm.setAutoInitEnabled(!wanted.isEmpty());
        for (String topic : wanted) fcm.subscribeToTopic(topic);
        for (String topic : removed) fcm.unsubscribeFromTopic(topic);
        call.resolve();
    }

    private void createChannels(String info, String version) {
        NotificationManager m = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        m.createNotificationChannel(new NotificationChannel(CHANNEL_INFO, info, NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel(CHANNEL_VERSION, version, NotificationManager.IMPORTANCE_DEFAULT));
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        report(intent);
    }

    /** Notification touchée : seul un type connu est transmis à l'application, jamais un texte ou un lien. */
    private void report(Intent intent) {
        String kind = intent == null ? null : intent.getStringExtra(KIND);
        if (kind == null || !KINDS.contains(kind)) return;
        intent.removeExtra(KIND);
        JSObject r = new JSObject();
        r.put(KIND, kind);
        notifyListeners("opened", r, true);
    }
}
