package cm.locapharm.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.google.firebase.messaging.FirebaseMessagingService;

/**
 * Affiche les notifications de l'éditeur avec le vrai logo. Application fermée, Firebase les afficherait lui-même, sans logo :
 * on les dessine donc ici, avant lui, puis on lui rend le message sans sa partie visible. Si Firebase renomme un jour ces
 * champs, il reprend simplement son affichage standard, avec la petite icône et le vert du manifeste.
 */
public class PushMessagingService extends FirebaseMessagingService {

    private static final String[] PREFIXES = { "gcm.n.", "gcm.notification." };

    @Override
    public void handleIntent(Intent intent) {
        Bundle extras = intent == null ? null : intent.getExtras();
        if (extras != null) {
            String title = field(extras, "title");
            String body = field(extras, "body");
            if ("1".equals(field(extras, "e")) && title != null && body != null) {
                show(title, body, "version".equals(extras.getString(PushTopicsPlugin.KIND)));
                for (String p : PREFIXES) intent.removeExtra(p + "e");
            }
        }
        super.handleIntent(intent);
    }

    private static String field(Bundle extras, String name) {
        for (String p : PREFIXES) {
            String v = extras.getString(p + name);
            if (v != null) return v;
        }
        return null;
    }

    private void show(String title, String body, boolean version) {
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) return;
        open.putExtra(PushTopicsPlugin.KIND, version ? "version" : "info");
        int id = version ? 21 : 22;
        PendingIntent tap = PendingIntent.getActivity(
            this,
            id,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        NotificationManager m = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        m.notify(
            id,
            new NotificationCompat.Builder(this, version ? PushTopicsPlugin.CHANNEL_VERSION : PushTopicsPlugin.CHANNEL_INFO)
                .setSmallIcon(R.drawable.ic_stat_locapharm)
                .setLargeIcon(BitmapFactory.decodeResource(getResources(), R.drawable.ic_notification_logo))
                .setColor(ContextCompat.getColor(this, R.color.notification_accent))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build()
        );
    }
}
