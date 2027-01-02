package id.chessone.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Memperbarui aplikasi dari dalam aplikasi: membaca versi terbaru di halaman Releases, mengunduh APK-nya, lalu menyerahkannya ke Android.
 * Android sendiri menolak APK yang kuncinya berbeda atau nomornya lebih kecil. Sisi tampilannya ada di src/client/versi.ts.
 */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    private static final String DONE = BuildConfig.APPLICATION_ID + ".UPDATE";
    private final AtomicBoolean busy = new AtomicBoolean();
    private volatile PluginCall waiting;
    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            result(intent);
        }
    };

    private static class Failure extends Exception {

        final String code;

        Failure(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    @Override
    public void load() {
        ContextCompat.registerReceiver(getContext(), receiver, new IntentFilter(DONE), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        getContext().unregisterReceiver(receiver);
    }

    /** Nomor versi yang terpasang dan yang terbaru. */
    @PluginMethod
    public void check(PluginCall call) {
        run(call, () -> {
            JSONObject latest = latest();
            JSObject out = new JSObject();
            out.put("installed", BuildConfig.VERSION_CODE);
            out.put("latest", latest.getInt("build"));
            out.put("size", latest.getLong("size"));
            out.put("allowed", getContext().getPackageManager().canRequestPackageInstalls());
            call.resolve(out);
        });
    }

    /** Mengunduh lalu memasang. Bila berhasil, Android menutup aplikasi ini, jadi panggilannya hanya kembali saat gagal. */
    @PluginMethod
    public void install(PluginCall call) {
        if (getContext().getPackageManager().canRequestPackageInstalls()) {
            start(call);
            return;
        }
        // Sekali saja: pemain mengizinkan ChessOne memasang pembaruannya sendiri.
        Uri self = Uri.parse("package:" + getContext().getPackageName());
        startActivityForResult(call, new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, self), "permitted");
    }

    @ActivityCallback
    private void permitted(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (getContext().getPackageManager().canRequestPackageInstalls()) start(call);
        else call.reject("Izin memasang belum diberikan", "izin");
    }

    private void start(PluginCall call) {
        if (!busy.compareAndSet(false, true)) {
            call.reject("Pembaruan sedang berjalan", "sibuk");
            return;
        }
        run(call, () -> {
            try {
                download(call);
            } catch (Exception e) {
                busy.set(false);
                throw e;
            }
        });
    }

    private void download(PluginCall call) throws Exception {
        JSONObject latest = latest();
        long size = latest.getLong("size");
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) {
            try {
                installer.abandonSession(old.getSessionId());
            } catch (SecurityException e) {
                Logger.warn("Sisa pembaruan lama tidak bisa dihapus: " + e.getMessage());
            }
        }
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(getContext().getPackageName());
        params.setSize(size);
        // Android 12 ke atas boleh memasang tanpa bertanya lagi bila versi yang terpasang juga berasal dari ChessOne.
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            HttpURLConnection http = open(BuildConfig.UPDATE_URL + "/ChessOne.apk");
            try (InputStream in = http.getInputStream(); OutputStream out = session.openWrite("ChessOne.apk", 0, size)) {
                byte[] buffer = new byte[65536];
                long got = 0;
                int shown = -1;
                for (int n; (n = in.read(buffer)) > 0; ) {
                    got += n;
                    if (got > size) break;
                    out.write(buffer, 0, n);
                    digest.update(buffer, 0, n);
                    int percent = (int) ((got * 100) / size);
                    if (percent == shown) continue;
                    shown = percent;
                    JSObject event = new JSObject();
                    event.put("percent", percent);
                    notifyListeners("progress", event);
                }
                session.fsync(out);
            } finally {
                http.disconnect();
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format("%02x", b));
            // Terjadi bila versi yang lebih baru terbit di tengah unduhan, atau unduhannya terpotong.
            if (!hex.toString().equals(latest.getString("sha256"))) throw new Failure("unduhan", "Isi unduhan tidak cocok");
            waiting = call;
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            Intent done = new Intent(DONE).setPackage(getContext().getPackageName());
            session.commit(PendingIntent.getBroadcast(getContext(), 0, done, flags).getIntentSender());
        } catch (Exception e) {
            waiting = null;
            try {
                installer.abandonSession(id);
            } catch (SecurityException gone) {
                Logger.warn("Pembaruan sudah dibatalkan: " + gone.getMessage());
            }
            throw e;
        }
    }

    /** Kabar dari Android: minta persetujuan pemain, atau gagal. */
    private void result(Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null && getActivity() != null) {
                getActivity().startActivity(ask);
                return;
            }
        }
        PluginCall call = waiting;
        waiting = null;
        busy.set(false);
        if (call == null) return;
        if (status == PackageInstaller.STATUS_SUCCESS) {
            call.resolve();
            return;
        }
        String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        Logger.error("Pembaruan gagal dipasang: " + status + " " + message, null);
        String code = status == PackageInstaller.STATUS_FAILURE_ABORTED ? "batal" : status == PackageInstaller.STATUS_FAILURE_STORAGE ? "ruang" : "pasang";
        call.reject(message == null ? "Gagal dipasang" : message, code);
    }

    private JSONObject latest() throws Exception {
        HttpURLConnection http = open(BuildConfig.UPDATE_URL + "/versi.json");
        try (InputStream in = http.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            for (int n; (n = in.read(buffer)) > 0 && out.size() < 65536; ) out.write(buffer, 0, n);
            return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            http.disconnect();
        }
    }

    private HttpURLConnection open(String url) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
        http.setConnectTimeout(15000);
        http.setReadTimeout(30000);
        http.setUseCaches(false);
        if (http.getResponseCode() != 200) {
            http.disconnect();
            throw new IOException("HTTP " + http.getResponseCode());
        }
        return http;
    }

    private interface Job {
        void run() throws Exception;
    }

    /** Unduhan berjalan di utas sendiri supaya plugin lain tidak ikut menunggu. */
    private void run(PluginCall call, Job job) {
        new Thread(
            () -> {
                try {
                    job.run();
                } catch (Failure e) {
                    call.reject(e.getMessage(), e.code);
                } catch (Exception e) {
                    String text = String.valueOf(e.getMessage());
                    boolean full = text.contains("ENOSPC") || text.contains("not enough space");
                    call.reject(text, full ? "ruang" : "unduhan", e);
                }
            },
            "pembaruan"
        ).start();
    }
}
