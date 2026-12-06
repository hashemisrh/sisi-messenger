package app.sisi.messenger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

/** Restarts the message listener after the phone reboots. */
public class SisiBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        SharedPreferences p = c.getSharedPreferences("sisi_notifier", Context.MODE_PRIVATE);
        if (p.getBoolean("enabled", false) && !p.getString("token", "").isEmpty()) {
            try {
                Intent s = new Intent(c, SisiNotifierService.class);
                if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s);
                else c.startService(s);
            } catch (Exception ignored) {
            }
        }
    }
}
