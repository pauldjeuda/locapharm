package cm.locapharm.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * Annonce des nouvelles versions par Firebase Cloud Messaging. Le téléphone s'abonne à un sujet commun à tous
 * (« maj-android-fr » ou « -en ») : aucun identifiant n'est reçu ni conservé par Locapharm.
 * Rien n'est demandé à Google tant que l'utilisateur n'a pas accepté (`auto_init` coupé dans le manifeste).
 */
@CapacitorPlugin(name = "UpdatePush")
public class UpdatePushPlugin extends Plugin {

    static final String CHANNEL = "maj";
    static final String EXTRA = "lp";
    private static final String TOPIC = "maj-android-";

    @Override
    public void load() {
        NotificationManager manager = getContext().getSystemService(NotificationManager.class);
        String name = getContext().getString(R.string.channel_updates);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_DEFAULT));
        Intent intent = getActivity().getIntent();
        // Relance depuis les applications récentes : l'ancienne notification ne doit pas se rejouer.
        if (intent != null && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) opened(intent);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        opened(intent);
    }

    private void opened(Intent intent) {
        if (!"update".equals(intent.getStringExtra(EXTRA))) return;
        intent.removeExtra(EXTRA);
        notifyListeners("opened", new JSObject(), true);
    }

    private boolean available() {
        return !FirebaseApp.getApps(getContext()).isEmpty();
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", available());
        call.resolve(r);
    }

    @PluginMethod
    public void subscribe(PluginCall call) {
        if (!available()) {
            call.reject("NO_FIREBASE");
            return;
        }
        String lang = "en".equals(call.getString("lang")) ? "en" : "fr";
        FirebaseMessaging fcm = FirebaseMessaging.getInstance();
        fcm.setAutoInitEnabled(true);
        fcm.unsubscribeFromTopic(TOPIC + ("en".equals(lang) ? "fr" : "en"));
        fcm.subscribeToTopic(TOPIC + lang).addOnCompleteListener((task) -> {
            if (task.isSuccessful()) call.resolve();
            else call.reject("SUBSCRIBE");
        });
    }

    /** Coupe tout : plus d'abonnement, et l'identifiant Firebase du téléphone est supprimé. */
    @PluginMethod
    public void unsubscribe(PluginCall call) {
        if (!available()) {
            call.resolve();
            return;
        }
        FirebaseMessaging fcm = FirebaseMessaging.getInstance();
        fcm.setAutoInitEnabled(false);
        fcm.deleteToken().addOnCompleteListener((task) -> {
            if (task.isSuccessful()) call.resolve();
            else call.reject("UNSUBSCRIBE");
        });
    }
}
