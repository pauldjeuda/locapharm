package cm.locapharm.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.regex.Pattern;

/**
 * Téléchargement et installation d'une mise à jour de l'application depuis les releases GitHub du dépôt.
 * Garde-fous : URL limitée au dépôt (HTTPS), nom de fichier strict, empreinte sha256 vérifiée si fournie.
 * L'installation elle-même est confirmée par l'utilisateur dans l'installateur Android.
 */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

    private static final String URL_PREFIX = "https://github.com/pauldjeuda/locapharm/releases/download/";
    private static final Pattern NAME = Pattern.compile("^locapharm-\\d+\\.\\d+\\.\\d+-b\\d+\\.apk$");
    private volatile boolean cancelled = false;

    private File dir() {
        File d = new File(getContext().getCacheDir(), "updates");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject r = new JSObject();
        r.put("allowed", Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        call.resolve();
    }

    @PluginMethod
    public void download(final PluginCall call) {
        final String url = call.getString("url", "");
        final String fileName = call.getString("fileName", "");
        final String expected = call.getString("sha256");
        if (url == null || !url.startsWith(URL_PREFIX) || fileName == null || !NAME.matcher(fileName).matches()) {
            call.reject("INVALID_REQUEST");
            return;
        }
        cancelled = false;
        new Thread(() -> {
            File target = new File(dir(), fileName);
            File part = new File(dir(), fileName + ".part");
            HttpURLConnection c = null;
            try {
                for (File old : dir().listFiles()) if (!old.getName().equals(fileName)) old.delete();
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                if (c.getResponseCode() != 200) {
                    call.reject("HTTP_" + c.getResponseCode());
                    return;
                }
                long total = c.getContentLengthLong();
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                long received = 0;
                long lastEmit = 0;
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelled) {
                            part.delete();
                            call.reject("CANCELLED");
                            return;
                        }
                        out.write(buf, 0, n);
                        md.update(buf, 0, n);
                        received += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 150) {
                            lastEmit = now;
                            JSObject p = new JSObject();
                            p.put("received", received);
                            p.put("total", total);
                            notifyListeners("progress", p);
                        }
                    }
                }
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format("%02x", b));
                if (expected != null && !expected.isEmpty() && !expected.equalsIgnoreCase(hex.toString())) {
                    part.delete();
                    call.reject("INTEGRITY");
                    return;
                }
                if (target.exists()) target.delete();
                if (!part.renameTo(target)) {
                    call.reject("STORAGE");
                    return;
                }
                JSObject p = new JSObject();
                p.put("received", received);
                p.put("total", received);
                notifyListeners("progress", p);
                JSObject r = new JSObject();
                r.put("sha256", hex.toString());
                call.resolve(r);
            } catch (Exception e) {
                part.delete();
                call.reject("NETWORK");
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        String fileName = call.getString("fileName", "");
        if (fileName == null || !NAME.matcher(fileName).matches()) {
            call.reject("INVALID_REQUEST");
            return;
        }
        File f = new File(dir(), fileName);
        if (!f.exists()) {
            call.reject("MISSING_FILE");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
}
