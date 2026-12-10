package app.sisi.messenger;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

/** Small native bridge: local message alerts and fingerprint prompt. */
@CapacitorPlugin(name = "SisiNative")
public class SisiNativePlugin extends Plugin {

    private static final String CH_MSG = "sisi_messages";
    private static final String ALERT_PERMISSION = "android.permission.POST_NOTIFICATIONS";
    private boolean permissionRequested;

    private boolean canPostAlerts() {
        return Build.VERSION.SDK_INT < 33
                || ContextCompat.checkSelfPermission(getContext(), ALERT_PERMISSION) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void requestAlerts(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!permissionRequested && !canPostAlerts()) {
                permissionRequested = true;
                ActivityCompat.requestPermissions(getActivity(), new String[]{ALERT_PERMISSION}, 4711);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void notifyMessages(PluginCall call) {
        int count = call.getData().optInt("count", 0);
        if (count > 0 && canPostAlerts()) {
            NotificationManager manager = getContext().getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(CH_MSG, "Messages", NotificationManager.IMPORTANCE_HIGH);
                channel.enableVibration(true);
                manager.createNotificationChannel(channel);
            }
            notifyNew(manager, count, call.getString("lang", "fa"));
        }
        call.resolve();
    }

    private int smallIcon() {
        int id = getContext().getResources().getIdentifier("ic_stat_sisi", "drawable", getContext().getPackageName());
        return id != 0 ? id : android.R.drawable.stat_notify_chat;
    }

    private PendingIntent openApp() {
        Intent open = new Intent(getContext(), getActivity().getClass());
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(getContext(), 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void notifyNew(NotificationManager manager, int n, String lang) {
        String text = "fa".equals(lang) ? (n + " پیام جدید") : (n + (n == 1 ? " new message" : " new messages"));
        Notification note = new NotificationCompat.Builder(getContext(), CH_MSG)
                .setSmallIcon(smallIcon())
                .setContentTitle("sisi")
                .setContentText(text)
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setContentIntent(openApp())
                .build();

        manager.notify(2, note);
    }

    @PluginMethod
    public void bioCheck(PluginCall call) {
        int r = BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        String reason = "";
        if (r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) reason = "no fingerprint enrolled";
        else if (r == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) reason = "no sensor";
        else if (r == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) reason = "sensor unavailable";
        else if (r != BiometricManager.BIOMETRIC_SUCCESS) reason = "code " + r;
        JSObject o = new JSObject();
        o.put("available", r == BiometricManager.BIOMETRIC_SUCCESS);
        o.put("reason", reason);
        call.resolve(o);
    }

    @PluginMethod
    public void bioAuth(final PluginCall call) {
        final FragmentActivity a = getActivity();
        final String title = call.getString("title", "sisi");
        final String cancel = call.getString("cancel", "Cancel");
        a.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Executor ex = ContextCompat.getMainExecutor(a);
                    BiometricPrompt bp = new BiometricPrompt(a, ex, new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                            call.resolve();
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, CharSequence errString) {
                            call.reject(String.valueOf(errString));
                        }
                    });
                    BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                            .setTitle(title)
                            .setNegativeButtonText(cancel)
                            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                            .build();
                    bp.authenticate(info);
                } catch (Exception e) {
                    call.reject(String.valueOf(e.getMessage()));
                }
            }
        });
    }
}
