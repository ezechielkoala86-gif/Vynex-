package com.baievive.course;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Affiche le jeu, rangé dans les « assets » de l'application, en plein écran et sans Internet. */
public class Jeu extends Activity {
    /* Domaine réservé par Google pour servir des fichiers locaux : il ne mène à aucun site. */
    private static final String HOTE = "appassets.androidplatform.net";
    private WebView vue;

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) try { // image jusque sous l'encoche
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1);
            getWindow().setAttributes(p);
        } catch (Exception e) { /* sans gravité */ }
        vue = new WebView(this);
        vue.setBackgroundColor(0xff0b2530);
        vue.setOverScrollMode(View.OVER_SCROLL_NEVER);
        vue.setHapticFeedbackEnabled(false);
        WebSettings s = vue.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        vue.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String c = r.getUrl().getPath();
                if (!HOTE.equals(r.getUrl().getHost()) || c == null) return vide();
                if (c.equals("/")) c = "/index.html";
                try {
                    Map<String, String> h = new HashMap<String, String>();
                    h.put("Cache-Control", "no-store");
                    return new WebResourceResponse(type(c), c.endsWith(".html") || c.endsWith(".js") ? "utf-8" : null, 200, "OK", h, getAssets().open("jeu" + c));
                } catch (IOException e) { return vide(); }
            }
            /* sans @Override : cette forme date d'Android 7, la bibliothèque de compilation est celle d'Android 6 */
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOTE.equals(r.getUrl().getHost()); }
        });
        setContentView(vue);
        vue.loadUrl("https://" + HOTE + "/index.html");
    }
    private static WebResourceResponse vide() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Absent", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }
    private static String type(String c) {
        if (c.endsWith(".html")) return "text/html";
        if (c.endsWith(".js")) return "text/javascript";
        if (c.endsWith(".webp")) return "image/webp";
        if (c.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
    private void pleinEcran() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) pleinEcran(); }
    @Override protected void onResume() { super.onResume(); vue.onResume(); vue.resumeTimers(); pleinEcran(); }
    @Override protected void onPause() { vue.evaluateJavascript("window.veille&&window.veille()", null); vue.onPause(); super.onPause(); }
    @Override protected void onDestroy() { vue.destroy(); super.onDestroy(); }
    /* Retour : pause, puis menu, puis sortie du jeu. */
    @Override public void onBackPressed() {
        vue.evaluateJavascript("window.retour?window.retour():0", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"1".equals(v)) finish(); }
        });
    }
}
