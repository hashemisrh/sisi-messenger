package app.sisi.messenger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static volatile boolean visible;
    static final String EXTRA_PEER = "sisi.notification.peer";
    private String notificationPeer = "";
    private String groupInvite = "";

    String takeNotificationPeer() {
        String peer = notificationPeer;
        notificationPeer = "";
        return peer;
    }

    String takeGroupInvite() {
        String token = groupInvite;
        groupInvite = "";
        return token;
    }

    private void captureNotification(Intent intent) {
        if (intent == null) return;
        Uri uri = intent.getData();
        if (uri != null && "sisi".equals(uri.getScheme()) && "group".equals(uri.getHost())) {
            String path = uri.getPath();
            if (path != null && path.matches("/[a-f0-9]{64}")) {
                groupInvite = path.substring(1);
                intent.setData(null);
            }
        }
        String peer = intent.getStringExtra(EXTRA_PEER);
        if (peer != null) {
            notificationPeer = peer;
            intent.removeExtra(EXTRA_PEER);
        }
    }

    @Override
    public void onNewIntent(Intent intent) {
        captureNotification(intent);
        super.onNewIntent(intent);
        if (getBridge() != null) {
            getBridge().getWebView().evaluateJavascript(
                    "if(window.sisiOpenNotification)window.sisiOpenNotification()", null);
        }
    }
    private static int startedActivities;
    private final BroadcastReceiver deviceUnlock = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_USER_PRESENT.equals(intent.getAction()) && getBridge() != null) {
                getBridge().getWebView().evaluateJavascript(
                        "if(window.sisiDeviceUnlocked)window.sisiDeviceUnlocked()", null);
            }
        }
    };

    @Override
    public void onStart() {
        super.onStart();
        visible = ++startedActivities > 0;
    }

    @Override
    public void onStop() {
        visible = --startedActivities > 0;
        super.onStop();
    }

    @Override
    public void onDestroy() {
        unregisterReceiver(deviceUnlock);
        super.onDestroy();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        captureNotification(getIntent());
        registerPlugin(SisiNativePlugin.class);
        super.onCreate(savedInstanceState);
        ContextCompat.registerReceiver(this, deviceUnlock, new IntentFilter(Intent.ACTION_USER_PRESENT),
                ContextCompat.RECEIVER_EXPORTED);
        // Back button: ask the web app to go back one screen; leave the app only from the main screen.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    finish();
                    return;
                }
                wv.evaluateJavascript(
                        "(function(){try{return window.sisiBack?window.sisiBack():false}catch(e){return false}})()",
                        new ValueCallback<String>() {
                            @Override
                            public void onReceiveValue(String value) {
                                if (!"true".equals(value)) finish();
                            }
                        });
            }
        });
    }
}
