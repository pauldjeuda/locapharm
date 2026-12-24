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
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicLong;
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
            try {
                for (File old : dir().listFiles()) if (!old.getName().equals(fileName)) old.delete();
                part.delete();
                // Sonde : taille totale, URL finale après redirection, support des plages d'octets.
                HttpURLConnection probe = open(url, 0, 0);
                int code = probe.getResponseCode();
                long total = -1;
                URL finalUrl = probe.getURL();
                if (code == 206) {
                    String cr = probe.getHeaderField("Content-Range");
                    if (cr != null && cr.contains("/")) total = Long.parseLong(cr.substring(cr.indexOf('/') + 1).trim());
                } else if (code == 200) {
                    total = probe.getContentLengthLong();
                } else {
                    probe.disconnect();
                    call.reject("HTTP_" + code);
                    return;
                }
                probe.disconnect();
                final AtomicLong received = new AtomicLong(0);
                final long size = total;
                if (code == 206 && total > 1_000_000) {
                    int parts = total > 8_000_000 ? 6 : 3;
                    try (RandomAccessFile raf = new RandomAccessFile(part, "rw")) {
                        raf.setLength(total);
                    }
                    long chunk = (total + parts - 1) / parts;
                    final Exception[] failure = new Exception[1];
                    Thread[] ts = new Thread[parts];
                    for (int k = 0; k < parts; k++) {
                        final long from = k * chunk;
                        final long to = Math.min(total - 1, from + chunk - 1);
                        ts[k] = new Thread(() -> {
                            try {
                                fetchRange(finalUrl.toString(), from, to, part, received);
                            } catch (Exception e) {
                                synchronized (failure) {
                                    if (failure[0] == null) failure[0] = e;
                                }
                                cancelled = true;
                            }
                        });
                        ts[k].start();
                    }
                    long lastEmit = 0;
                    boolean alive = true;
                    while (alive) {
                        alive = false;
                        for (Thread t : ts) if (t.isAlive()) alive = true;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 150) {
                            lastEmit = now;
                            emit(received.get(), size);
                        }
                        Thread.sleep(50);
                    }
                    if (failure[0] != null) {
                        part.delete();
                        call.reject(failure[0] instanceof CancelledException ? "CANCELLED" : "NETWORK");
                        return;
                    }
                } else {
                    HttpURLConnection c = open(finalUrl.toString(), -1, -1);
                    if (c.getResponseCode() != 200) {
                        call.reject("HTTP_" + c.getResponseCode());
                        return;
                    }
                    try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                        byte[] buf = new byte[262144];
                        int n;
                        long lastEmit = 0;
                        while ((n = in.read(buf)) > 0) {
                            if (cancelled) {
                                part.delete();
                                call.reject("CANCELLED");
                                return;
                            }
                            out.write(buf, 0, n);
                            long r = received.addAndGet(n);
                            long now = System.currentTimeMillis();
                            if (now - lastEmit > 150) {
                                lastEmit = now;
                                emit(r, size);
                            }
                        }
                    } finally {
                        c.disconnect();
                    }
                }
                if (cancelled) {
                    part.delete();
                    call.reject("CANCELLED");
                    return;
                }
                if (total > 0 && part.length() != total) {
                    part.delete();
                    call.reject("NETWORK");
                    return;
                }
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                try (InputStream in = new FileInputStream(part)) {
                    byte[] buf = new byte[262144];
                    int n;
                    while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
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
                emit(part.exists() ? part.length() : target.length(), target.length());
                JSObject r = new JSObject();
                r.put("sha256", hex.toString());
                call.resolve(r);
            } catch (Exception e) {
                part.delete();
                call.reject("NETWORK");
            }
        }).start();
    }

    private static class CancelledException extends Exception {}

    private void emit(long received, long total) {
        JSObject p = new JSObject();
        p.put("received", received);
        p.put("total", total);
        notifyListeners("progress", p);
    }

    /** Ouvre une connexion ; from/to >= 0 demande une plage d'octets. Pas de compression : un APK est déjà compressé. */
    private HttpURLConnection open(String url, long from, long to) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("Accept-Encoding", "identity");
        if (from >= 0) c.setRequestProperty("Range", "bytes=" + from + "-" + to);
        return c;
    }

    private void fetchRange(String url, long from, long to, File part, AtomicLong received) throws Exception {
        for (int attempt = 0; attempt < 3; attempt++) {
            long pos = from;
            HttpURLConnection c = null;
            try {
                c = open(url, pos, to);
                if (c.getResponseCode() != 206) throw new Exception("HTTP_" + c.getResponseCode());
                try (InputStream in = c.getInputStream(); RandomAccessFile raf = new RandomAccessFile(part, "rw")) {
                    raf.seek(pos);
                    byte[] buf = new byte[131072];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelled) throw new CancelledException();
                        raf.write(buf, 0, n);
                        pos += n;
                        received.addAndGet(n);
                    }
                }
                if (pos > to) return;
                throw new Exception("SHORT");
            } catch (CancelledException e) {
                throw e;
            } catch (Exception e) {
                // Reprend là où la plage s'est arrêtée au lieu de tout recommencer.
                if (attempt == 2) throw e;
                from = pos;
            } finally {
                if (c != null) c.disconnect();
            }
        }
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
