package app.sisi.messenger;

import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SisiNativePlugin.class);
        super.onCreate(savedInstanceState);
        // Remove the token and polling settings left by older versions.
        getSharedPreferences("sisi_notifier", MODE_PRIVATE).edit().clear().apply();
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
