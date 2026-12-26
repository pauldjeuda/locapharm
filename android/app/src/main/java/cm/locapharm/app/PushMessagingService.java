package cm.locapharm.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Application ouverte : Android n'affiche rien de lui-même, la notification est créée ici. Fermée, Firebase s'en charge. */
public class PushMessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(RemoteMessage message) {
        RemoteMessage.Notification n = message.getNotification();
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (n == null || open == null) return;
        boolean version = "version".equals(message.getData().get(PushTopicsPlugin.KIND));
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
                .setContentTitle(n.getTitle())
                .setContentText(n.getBody())
                .setStyle(new NotificationCompat.BigTextStyle().bigText(n.getBody()))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build()
        );
    }
}
