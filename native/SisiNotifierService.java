package app.sisi.messenger;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.net.ConnectivityManager;
import android.net.Network;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Foreground service that checks the sisi server every few seconds for new messages
 * and shows a notification (with sound) when the app is not open. No Google services needed.
 * Messages are end-to-end encrypted, so the notification only says how many arrived.
 */
public class SisiNotifierService extends Service {
    private static final String CH_SVC = "sisi_service";
    static final int MESSAGE_NOTIFICATION_ID = 2;
    private static final String CH_MSG = "sisi_messages";
    private volatile boolean running = false;
    private Thread worker;

    private final Semaphore networkWake = new Semaphore(0);
    private final ConnectivityManager.NetworkCallback networkCallback = new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network network) {
            if (networkWake.availablePermits() == 0) networkWake.release();
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(networkCallback);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannels();
        Notification n = ongoing();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING);
        } else {
            startForeground(1, n);
        }
        if (worker == null || !worker.isAlive()) {
            running = true;
            worker = new Thread(new Runnable() {
                @Override
                public void run() {
                    loop();
                }
            }, "sisi-poll");
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(networkCallback);
        if (worker != null) worker.interrupt();
        super.onDestroy();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("sisi_notifier", Context.MODE_PRIVATE);
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel svc = new NotificationChannel(CH_SVC, "Connection", NotificationManager.IMPORTANCE_MIN);
        NotificationChannel msg = new NotificationChannel(CH_MSG, "Messages", NotificationManager.IMPORTANCE_HIGH);
        msg.enableVibration(true);
        nm.createNotificationChannel(svc);
        nm.createNotificationChannel(msg);
    }

    private static int smallIcon(Context context) {
        int id = context.getResources().getIdentifier("ic_stat_sisi", "drawable", context.getPackageName());
        return id != 0 ? id : android.R.drawable.stat_notify_chat;
    }

    private static PendingIntent openApp(Context context) {
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        return PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification ongoing() {
        boolean fa = "fa".equals(prefs().getString("lang", "fa"));
        return new NotificationCompat.Builder(this, CH_SVC)
                .setSmallIcon(smallIcon(this))
                .setContentTitle("sisi")
                .setContentText(fa ? "آماده‌ی دریافت پیام" : "Listening for messages")
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(openApp(this))
                .build();
    }

    static void postMessages(Context context, int n, String lang, boolean alert, String peer, String sender) {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH_MSG) == null) {
            NotificationChannel channel = new NotificationChannel(CH_MSG, "Messages", NotificationManager.IMPORTANCE_HIGH);
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }
        String text = "fa".equals(lang) ? (n + " پیام خوانده‌نشده") : (n + (n == 1 ? " unread message" : " unread messages"));
        Intent open = new Intent(context, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra(MainActivity.EXTRA_PEER, peer);
        PendingIntent target = PendingIntent.getActivity(context, MESSAGE_NOTIFICATION_ID, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification note = new NotificationCompat.Builder(context, CH_MSG)
                .setSmallIcon(smallIcon(context))
                .setContentTitle(sender.isEmpty() ? "sisi" : sender)
                .setAutoCancel(true)
                .setContentText(text)
                .setNumber(n)
                .setSilent(!alert)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setContentIntent(target)
                .build();
        nm.notify(MESSAGE_NOTIFICATION_ID, note);
    }

    private static String readAll(InputStream in) throws IOException {
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = r.readLine()) != null) sb.append(line);
        r.close();
        return sb.toString();
    }

    private void loop() {
        int backoff = 0;
        while (running) {
            SharedPreferences p = prefs();
            String token = p.getString("token", "");
            String api = p.getString("api", "");
            int interval = Math.max(15, p.getInt("interval", 60));
            if (token.isEmpty() || api.isEmpty() || !p.getBoolean("enabled", false)) {
                stopSelf();
                return;
            }
            HttpURLConnection c = null;
            try {
                if (MainActivity.visible) {
                    Thread.sleep(1000);
                    continue;
                }
                long since = p.getLong("since", 0);
                c = (HttpURLConnection) new URL(api + "/api/ping?since=" + since).openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                c.setRequestProperty("Authorization", "Bearer " + token);
                int code = c.getResponseCode();
                if (code == 401) {
                    if (!token.equals(p.getString("token", ""))) continue;
                    p.edit().remove("token").putBoolean("enabled", false).apply();
                    stopSelf();
                    return;
                }
                if (code == 200) {
                    JSONObject j = new JSONObject(readAll(c.getInputStream()));
                    int n = j.optInt("n", 0);
                    long latest = j.optLong("latest", 0);
                    if (n > 0 && latest > p.getLong("since", 0) && running
                            && !MainActivity.visible && token.equals(p.getString("token", ""))) {
                        int unread = j.optInt("unread", p.getInt("unread", 0) + n);
                        p.edit().putLong("since", latest).putInt("unread", unread).apply();
                        String peer = j.optString("peer");
                        String sender = j.optString("sender");
                        try {
                            sender = new JSONObject(p.getString("names", "{}")).optString(peer, sender);
                        } catch (org.json.JSONException ignored) { }
                        postMessages(this, unread, p.getString("lang", "fa"), true, peer, sender);
                    }
                    backoff = 0;
                } else {
                    backoff = Math.min(backoff + 1, 6);
                }
            } catch (InterruptedException e) {
                if (!running) return;
            } catch (Exception e) {
                backoff = Math.min(backoff + 1, 6);
            } finally {
                if (c != null) c.disconnect();
            }
            try {
                networkWake.tryAcquire(interval + backoff * 5L, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                if (!running) return;
            }
        }
    }
}
