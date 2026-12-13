package in.stillworks.play;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends AppCompatActivity {
    private static final String APP_URL = "https://play.stillworks.in/";
    private static final int PERMISSION_REQUEST_CODE = 1001;

    private StillWorksWebView webView;
    private String pendingAuthToken = null;
    private boolean isActivityVisible = false;
    private boolean mediaServiceStarted = false;

    private final BroadcastReceiver mediaCmdReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String cmd = intent.getStringExtra(StillWorksMediaService.EXTRA_CMD);
            if (cmd != null && webView != null) {
                String safeCmd = cmd.replaceAll("[^a-z0-9:]", "");
                webView.post(() -> webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('stillworks-media-action',{detail:'" + safeCmd + "'}));",
                        null
                ));
            }
        }
    };

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#08070d"));
        getWindow().setNavigationBarColor(Color.parseColor("#08070d"));

        initWebView();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }
                webView.evaluateJavascript(
                        "(function(){return window.__stillworksHandleBack ? window.__stillworksHandleBack() : 'none';})()",
                        value -> {
                            String res = value != null ? value.replace("\"", "") : "none";
                            if ("handled".equals(res)) {
                                return;
                            }
                            if (!"root".equals(res) && webView.canGoBack()) {
                                webView.goBack();
                            } else {
                                moveTaskToBack(true);
                            }
                        }
                );
            }
        });

        requestAppPermissions();
        handleAuthIntent(getIntent());
        webView.loadUrl(APP_URL);

        IntentFilter filter = new IntentFilter(StillWorksMediaService.ACTION_MEDIA_CMD);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(mediaCmdReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(mediaCmdReceiver, filter);
        }
    }

    private void initWebView() {
        try {
            if (webView != null) {
                webView.stopLoading();
                webView.destroy();
            }
        } catch (Throwable ignored) {}

        webView = new StillWorksWebView(this);
        webView.setBackgroundColor(Color.parseColor("#08070d"));
        setContentView(webView);

        try {
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        } catch (Throwable ignored) {}

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(settings.getUserAgentString() + " StillWorksAndroid/1.2");

        webView.addJavascriptInterface(new StillWorksBridge(), "StillWorksNative");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public Bitmap getDefaultVideoPoster() {
                Bitmap bmp = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                bmp.eraseColor(Color.parseColor("#07070b"));
                return bmp;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                try {
                    Uri uri = request.getUrl();
                    String host = uri.getHost() != null ? uri.getHost() : "";
                    if (host.endsWith("stillworks.in") || host.contains("youtube.com") || host.contains("googlevideo.com")) {
                        return false;
                    }
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                } catch (Throwable ignored) {
                    return true;
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                try {
                    CookieManager.getInstance().flush();
                } catch (Throwable ignored) {}
                if (pendingAuthToken != null) {
                    deliverTokenToWebView(pendingAuthToken);
                    pendingAuthToken = null;
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                runOnUiThread(() -> {
                    initWebView();
                    if (webView != null) {
                        webView.loadUrl(APP_URL);
                    }
                });
                return true;
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        isActivityVisible = true;
    }

    @Override
    protected void onPause() {
        isActivityVisible = false;
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if ("in.stillworks.play".equals(data.getScheme()) && "auth".equals(data.getHost())) {
            String token = data.getQueryParameter("token");
            if (token != null && !token.isEmpty()) {
                pendingAuthToken = token;
                deliverTokenToWebView(token);
            }
        }
    }

    private void deliverTokenToWebView(String token) {
        if (webView == null) return;
        String escaped = token.replace("\\", "\\\\").replace("'", "\\'");
        webView.post(() -> webView.evaluateJavascript(
                "if(window.__stillworksAppLogin){window.__stillworksAppLogin('" + escaped + "');}",
                null
        ));
    }

    private void requestAppPermissions() {
        List<String> needed = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_MEDIA_AUDIO);
            }
        } else {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_EXTERNAL_STORAGE);
            }
            if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q &&
                    ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE)
                            != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(mediaCmdReceiver);
        } catch (Throwable ignored) {}
        try {
            if (webView != null) {
                webView.stopLoading();
                webView.destroy();
                webView = null;
            }
        } catch (Throwable ignored) {}
        super.onDestroy();
    }

    private class StillWorksBridge {
        @JavascriptInterface
        public void startGoogleLogin() {
            runOnUiThread(() -> {
                try {
                    CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder().build();
                    customTabsIntent.launchUrl(MainActivity.this, Uri.parse("https://play.stillworks.in/api/auth/google?platform=android"));
                } catch (Throwable e) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.stillworks.in/api/auth/google?platform=android")));
                    } catch (Throwable ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void updateMediaState(String title, String artist, String album, boolean isPlaying) {
            updateMediaStateV2(title, artist, album, "", isPlaying, 0L, 0L);
        }

        @JavascriptInterface
        public void updateMediaStateV2(
                String title,
                String artist,
                String album,
                String artworkUrl,
                boolean isPlaying,
                long durationMs,
                long positionMs
        ) {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.setKeepAliveWhenBackgrounded(isPlaying);
                }
                if (!isPlaying && !mediaServiceStarted) {
                    return;
                }
                if (!isActivityVisible && !mediaServiceStarted) {
                    return;
                }
                try {
                    Intent i = new Intent(MainActivity.this, StillWorksMediaService.class);
                    i.setAction(StillWorksMediaService.ACTION_UPDATE_STATE);
                    i.putExtra("title", title);
                    i.putExtra("artist", artist);
                    i.putExtra("album", album);
                    i.putExtra("artworkUrl", artworkUrl);
                    i.putExtra("isPlaying", isPlaying);
                    i.putExtra("durationMs", durationMs);
                    i.putExtra("positionMs", positionMs);
                    if (mediaServiceStarted) {
                        startService(i);
                    } else {
                        ContextCompat.startForegroundService(MainActivity.this, i);
                        mediaServiceStarted = true;
                    }
                } catch (Throwable ignored) {}
            });
        }

        @JavascriptInterface
        public void playNativeAudio(String url, String title, String artist, String album, String artworkUrl) {
            try {
                Intent i = new Intent(MainActivity.this, StillWorksMediaService.class);
                i.setAction(StillWorksMediaService.ACTION_PLAY_URL);
                i.putExtra("url", url);
                i.putExtra("title", title);
                i.putExtra("artist", artist);
                i.putExtra("album", album);
                i.putExtra("artworkUrl", artworkUrl);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(i);
                } else {
                    startService(i);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void pauseNativeAudio() {
            try {
                Intent i = new Intent(MainActivity.this, StillWorksMediaService.class);
                i.setAction(StillWorksMediaService.ACTION_PAUSE);
                startService(i);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void seekNativeAudio(long positionMs) {
            try {
                Intent i = new Intent(MainActivity.this, StillWorksMediaService.class);
                i.setAction(StillWorksMediaService.ACTION_SEEK);
                i.putExtra("positionMs", positionMs);
                startService(i);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void stopMediaService() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.setKeepAliveWhenBackgrounded(false);
                }
                if (!mediaServiceStarted) return;
                mediaServiceStarted = false;
                try {
                    Intent i = new Intent(MainActivity.this, StillWorksMediaService.class);
                    i.setAction(StillWorksMediaService.ACTION_STOP);
                    startService(i);
                } catch (Throwable ignored) {}
            });
        }
    }
}
