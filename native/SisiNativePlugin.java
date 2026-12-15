package app.sisi.messenger;

import android.app.NotificationManager;
import android.app.Notification;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.net.Uri;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.MimeTypeMap;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Executor;

/** Small native bridge: local message alerts and fingerprint prompt. */
@CapacitorPlugin(name = "SisiNative")
public class SisiNativePlugin extends Plugin {

    private static final String ALERT_PERMISSION = "android.permission.POST_NOTIFICATIONS";
    private boolean permissionRequested;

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
        org.json.JSONObject names = call.getData().optJSONObject("names");
        if (names != null) e.putString("names", names.toString());
        if (!call.getString("token", "").equals(p.getString("token", ""))) {
            e.putLong("since", since).remove("unread");
            getContext().getSystemService(NotificationManager.class).cancel(SisiNotifierService.MESSAGE_NOTIFICATION_ID);
        } else if (since > p.getLong("since", 0)) {
            e.putLong("since", since);
        }
        e.apply();
        try {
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
        prefs().edit().putBoolean("enabled", false).remove("token").remove("since").remove("unread").remove("names").apply();
        getContext().getSystemService(NotificationManager.class).cancel(SisiNotifierService.MESSAGE_NOTIFICATION_ID);
        getContext().stopService(new Intent(getContext(), SisiNotifierService.class));
        call.resolve();
    }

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
    public void takeNotificationPeer(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject result = new JSObject();
            MainActivity activity = (MainActivity) getActivity();
            result.put("peer", activity.takeNotificationPeer());
            result.put("invite", activity.takeGroupInvite());
            call.resolve(result);
        });
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getContext().getPackageName(), null));
            getActivity().startActivity(intent);
            call.resolve();
        });
    }

    @PluginMethod
    public void notifyMessages(PluginCall call) {
        org.json.JSONArray timestamps = call.getData().optJSONArray("timestamps");
        SharedPreferences p = prefs();
        long cursor = p.getLong("since", 0);
        long latest = cursor;
        int count = 0;
        if (timestamps != null) {
            for (int i = 0; i < timestamps.length(); i++) {
                long timestamp = timestamps.optLong(i, 0);
                if (timestamp > cursor) count++;
                latest = Math.max(latest, timestamp);
            }
        }
        if (p.getBoolean("enabled", false)) {
            int unread = Math.max(0, call.getData().optInt("unread", 0));
            p.edit().putLong("since", latest).putInt("unread", unread).apply();
            NotificationManager manager = getContext().getSystemService(NotificationManager.class);
            if (unread == 0) {
                manager.cancel(SisiNotifierService.MESSAGE_NOTIFICATION_ID);
            } else if (canPostAlerts()) {
                boolean alert = count > 0;
                for (android.service.notification.StatusBarNotification note : manager.getActiveNotifications()) {
                    if (note.getId() == SisiNotifierService.MESSAGE_NOTIFICATION_ID
                            && (alert || note.getNotification().number != unread
                            || !call.getString("sender", "").contentEquals(note.getNotification().extras.getString(Notification.EXTRA_TITLE, "")))) {
                        SisiNotifierService.postMessages(getContext(), unread, call.getString("lang", "fa"), alert, call.getString("peer", ""), call.getString("sender", ""));
                        call.resolve();
                        return;
                    }
                }
                if (alert) SisiNotifierService.postMessages(getContext(), unread, call.getString("lang", "fa"), true, call.getString("peer", ""), call.getString("sender", ""));
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void shareMessage(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND);
        String data = call.getString("data");
        try {
            if (data == null) {
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
            } else {
                Uri uri = writeShareFile(data, call.getString("name"), send);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(ClipData.newRawUri("sisi", uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
        } catch (Exception ex) {
            call.reject("Unable to prepare the shared file");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().startActivity(Intent.createChooser(send, null));
                call.resolve();
            } catch (Exception ex) {
                call.reject("Unable to open the Android share chooser");
            }
        });
    }

    private Uri writeShareFile(String data, String name, Intent send) throws Exception {
        boolean attachment = name != null;
        int comma = data.indexOf(',');
        if (comma < 0 || !data.startsWith("data:") || data.length() > (attachment ? 13982000 : 4194600)) {
            throw new IllegalArgumentException("Invalid attachment");
        }
        String header = data.substring(5, comma);
        String mime = header.split(";", 2)[0].toLowerCase(Locale.ROOT);
        if (!header.endsWith(";base64") || (!mime.equals("image/jpeg") && !mime.matches("audio/[a-z0-9.+-]+")
                && !(attachment && mime.equals("application/octet-stream")))) {
            throw new IllegalArgumentException("Unsupported attachment");
        }
        byte[] bytes = Base64.decode(data.substring(comma + 1), Base64.DEFAULT);
        if (bytes.length == 0 || bytes.length > (attachment ? 10 : 3) * 1024 * 1024) {
            throw new IllegalArgumentException("Attachment size");
        }
        File folder = new File(getContext().getCacheDir(), "shared-messages");
        if (!folder.isDirectory() && !folder.mkdirs() && !folder.isDirectory()) {
            throw new IllegalStateException("Share cache unavailable");
        }
        File[] copies = folder.listFiles();
        if (copies != null) {
            long cutoff = System.currentTimeMillis() - 24 * 3600 * 1000L;
            for (File copy : copies) {
                if (copy.lastModified() >= cutoff) continue;
                File[] children = copy.listFiles();
                if (children != null) for (File child : children) child.delete();
                copy.delete();
            }
        }

        File file;
        if (attachment) {
            String safeName = name.replace('/', '_').replace((char) 92, '_').replaceAll("[\\p{Cntrl}]", "_").trim();
            if (safeName.isEmpty() || safeName.equals(".") || safeName.equals("..")) safeName = "sisi-file";
            int dot = safeName.lastIndexOf('.');
            String suffix = dot > 0 && safeName.length() - dot <= 12 ? safeName.substring(dot) : "";
            String stem = suffix.isEmpty() ? safeName : safeName.substring(0, dot);
            if (stem.codePointCount(0, stem.length()) > 52) stem = stem.substring(0, stem.offsetByCodePoints(0, 52));
            File slot = new File(folder, UUID.randomUUID().toString());
            if (!slot.mkdir()) throw new IllegalStateException("Share cache unavailable");
            file = new File(slot, stem + suffix);
            String known = MimeTypeMap.getSingleton().getMimeTypeFromExtension(suffix.isEmpty()
                    ? "" : suffix.substring(1).toLowerCase(Locale.ROOT));
            if (known != null) mime = known;
        } else {
            String extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            if ("audio/webm".equals(mime)) extension = "webm";
            else if ("audio/mp4".equals(mime)) extension = "m4a";
            else if ("image/jpeg".equals(mime)) extension = "jpg";
            file = File.createTempFile("sisi-", extension == null ? ".audio" : "." + extension, folder);
        }
        try (FileOutputStream stream = new FileOutputStream(file)) {
            stream.write(bytes);
        }
        send.setType(mime);
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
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
