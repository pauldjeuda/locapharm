package cm.locapharm.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Application ouverte : Firebase n'affiche rien de lui-même, on montre donc la même notification. */
public class UpdateMessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        RemoteMessage.Notification n = message.getNotification();
        if (n == null || !"update".equals(message.getData().get(UpdatePushPlugin.EXTRA))) return;
        Intent open = new Intent(this, MainActivity.class).putExtra(UpdatePushPlugin.EXTRA, "update");
        PendingIntent tap = PendingIntent.getActivity(
            this,
            1,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, UpdatePushPlugin.CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_locapharm)
            .setColor(0xFF3F5A36)
            .setContentTitle(n.getTitle())
            .setContentText(n.getBody())
            .setAutoCancel(true)
            .setContentIntent(tap);
        getSystemService(NotificationManager.class).notify(UpdatePushPlugin.CHANNEL, 0, builder.build());
    }
}
