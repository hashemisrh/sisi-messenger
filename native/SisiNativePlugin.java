package app.sisi.messenger;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

/** Small native bridge: background message listener + fingerprint prompt. */
@CapacitorPlugin(name = "SisiNative")
public class SisiNativePlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("sisi_notifier", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void start(PluginCall call) {
        SharedPreferences p = prefs();
        long since = call.getData().optLong("since", 0);
        SharedPreferences.Editor e = p.edit();
        e.putString("api", call.getString("api", ""));
        e.putString("token", call.getString("token", ""));
        e.putInt("interval", call.getData().optInt("interval", 60));
        e.putString("lang", call.getString("lang", "fa"));
        e.putBoolean("enabled", true);
        if (since > p.getLong("since", 0)) e.putLong("since", since);
        e.apply();
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && ContextCompat.checkSelfPermission(getContext(), "android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(getActivity(), new String[]{"android.permission.POST_NOTIFICATIONS"}, 4711);
            }
            Intent s = new Intent(getContext(), SisiNotifierService.class);
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(s);
            else getContext().startService(s);
            call.resolve();
        } catch (Exception ex) {
            call.reject(String.valueOf(ex.getMessage()));
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        prefs().edit().putBoolean("enabled", false).remove("token").apply();
        getContext().stopService(new Intent(getContext(), SisiNotifierService.class));
        call.resolve();
    }

    /** Called every few seconds while the app is on screen so the service stays quiet. */
    @PluginMethod
    public void heartbeat(PluginCall call) {
        prefs().edit().putLong("fgAt", System.currentTimeMillis()).apply();
        call.resolve();
    }

    /** Called when the app goes to the background: remember what the user has already seen. */
    @PluginMethod
    public void background(PluginCall call) {
        SharedPreferences p = prefs();
        long since = call.getData().optLong("since", 0);
        SharedPreferences.Editor e = p.edit().putLong("fgAt", 0);
        if (since > p.getLong("since", 0)) e.putLong("since", since);
        e.apply();
        call.resolve();
    }

    @PluginMethod
    public void battery(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        boolean ignoring = true;
        if (Build.VERSION.SDK_INT >= 23 && pm != null) {
            ignoring = pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        JSObject o = new JSObject();
        o.put("ignoring", ignoring);
        call.resolve(o);
    }

    @PluginMethod
    public void requestBattery(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ex) {
            try {
                Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void bioCheck(PluginCall call) {
        int r = BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);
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
                            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                            .build();
                    bp.authenticate(info);
                } catch (Exception e) {
                    call.reject(String.valueOf(e.getMessage()));
                }
            }
        });
    }
}
