package dev.rakan.kids;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * يستضيف استوديو ركن الصغار داخل WebView من أصول محلية عبر أصل https محجوز.
 * لا يستخدم androidx، فيُبنى بأدوات SDK وحدها (aapt2 + javac + d8 + apksigner).
 */
public class MainActivity extends Activity {
    private static final String TAG = "RakanKids";
    private static final String HOST = "rakan.kids";
    private static final String START_URL = "https://" + HOST + "/index.html";
    private static final int REQ_PICK = 4101;

    private WebView web;
    private final Map<String, OutputStream> saves = new ConcurrentHashMap<>();
    private final Map<String, File> saveFiles = new HashMap<>();
    private final Map<String, String> saveNames = new HashMap<>();
    private final Map<String, String> saveMimes = new HashMap<>();
    private final Map<String, Uri> savedUris = new HashMap<>();
    private final AtomicInteger saveIds = new AtomicInteger(1);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(255, 245, 224));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(255, 245, 224));
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        hideSystemBars();
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }
        WebView.setWebContentsDebuggingEnabled(true);

        web.addJavascriptInterface(new HostBridge(), "AppHost");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url != null && HOST.equals(url.getHost())) {
                    return serveAsset(url.getPath());
                }
                return null;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "page finished: " + url);
            }
        });
        web.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) ->
                Log.i(TAG, "ignored download: " + url));
        web.loadUrl(START_URL);
    }

    private WebResourceResponse serveAsset(String rawPath) {
        String path = rawPath == null || rawPath.isEmpty() ? "/index.html" : rawPath;
        if (path.equals("/")) path = "/index.html";
        String assetPath = "web" + path;
        try {
            InputStream in = getAssets().open(assetPath);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", assetPath.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable");
            return new WebResourceResponse(mimeOf(assetPath), null, 200, "OK", headers, in);
        } catch (IOException missing) {
            if (!path.contains(".")) {
                try {
                    InputStream in = getAssets().open("web/index.html");
                    return new WebResourceResponse("text/html", "utf-8", 200, "OK", new HashMap<>(), in);
                } catch (IOException ignored) {
                    // يسقط إلى 404
                }
            }
            byte[] body = "Not Found".getBytes(StandardCharsets.UTF_8);
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(body));
        }
    }

    private static String mimeOf(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".glb")) return "model/gltf-binary";
        if (p.endsWith(".gltf")) return "model/gltf+json";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".wav")) return "audio/wav";
        if (p.endsWith(".mp4")) return "video/mp4";
        if (p.endsWith(".webm")) return "video/webm";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(typeof window.appBack === 'function') ? !!window.appBack() : false", value -> {
            if (!"true".equals(value)) {
                finish();
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_PICK) return;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            web.evaluateJavascript("window.__kidsPickFailed && window.__kidsPickFailed('cancelled')", null);
            return;
        }
        Uri uri = data.getData();
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("no stream");
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int read;
            int total = 0;
            while ((read = in.read(buf)) > 0) {
                total += read;
                if (total > 4 * 1024 * 1024) throw new IOException("file too large");
                bos.write(buf, 0, read);
            }
            String name = "story.json";
            try {
                String last = uri.getLastPathSegment();
                if (last != null) name = last.substring(last.lastIndexOf('/') + 1);
            } catch (Exception ignored) {
                // يبقى الاسم الافتراضي
            }
            String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            final String js = "window.__kidsPicked && window.__kidsPicked(" + JSONObject.quote(name) + ",\"" + b64 + "\")";
            runOnUiThread(() -> web.evaluateJavascript(js, null));
        } catch (Exception e) {
            Log.w(TAG, "pick failed", e);
            runOnUiThread(() -> web.evaluateJavascript("window.__kidsPickFailed && window.__kidsPickFailed('read')", null));
        }
    }

    private String saveToDownloads(String id) throws IOException {
        File temp = saveFiles.get(id);
        String name = saveNames.get(id);
        String mime = saveMimes.get(id);
        if (temp == null || name == null) throw new IOException("bad save id");
        ContentResolver resolver = getContentResolver();
        {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/RakanKids");
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("MediaStore refused");
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("no output");
                copy(temp, out);
            }
            savedUris.put(id, uri);
            return "Downloads/RakanKids/" + name;
        }
    }

    private static void copy(File from, OutputStream out) throws IOException {
        try (InputStream in = new java.io.FileInputStream(from)) {
            byte[] buf = new byte[128 * 1024];
            int read;
            while ((read = in.read(buf)) > 0) out.write(buf, 0, read);
        }
    }

    private class HostBridge {
        @JavascriptInterface
        public String platform() {
            return "android";
        }

        @JavascriptInterface
        public String saveStart(String name, String mime) {
            try {
                String id = "s" + saveIds.getAndIncrement();
                File temp = File.createTempFile("rakan-kids-", ".part", getCacheDir());
                OutputStream out = new FileOutputStream(temp);
                saves.put(id, out);
                saveFiles.put(id, temp);
                String safe = name == null ? "rakan-kids.mp4" : name.replaceAll("[^A-Za-z0-9._-]", "_");
                saveNames.put(id, safe);
                saveMimes.put(id, mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                return id;
            } catch (IOException e) {
                Log.e(TAG, "saveStart", e);
                return "";
            }
        }

        @JavascriptInterface
        public boolean saveChunk(String id, String base64) {
            OutputStream out = saves.get(id);
            if (out == null) return false;
            try {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (Exception e) {
                Log.e(TAG, "saveChunk", e);
                return false;
            }
        }

        @JavascriptInterface
        public String saveEnd(String id) {
            OutputStream out = saves.remove(id);
            if (out == null) return "ERR:no-save";
            try {
                out.flush();
                out.close();
                return saveToDownloads(id);
            } catch (IOException e) {
                Log.e(TAG, "saveEnd", e);
                return "ERR:" + e.getMessage();
            } finally {
                File temp = saveFiles.remove(id);
                if (temp != null) temp.delete();
                saveNames.remove(id);
                saveMimes.remove(id);
            }
        }

        @JavascriptInterface
        public void saveAbort(String id) {
            OutputStream out = saves.remove(id);
            if (out != null) {
                try {
                    out.close();
                } catch (IOException ignored) {
                    // لا شيء
                }
            }
            File temp = saveFiles.remove(id);
            if (temp != null) temp.delete();
            saveNames.remove(id);
            saveMimes.remove(id);
        }

        @JavascriptInterface
        public void pickFile() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
                try {
                    startActivityForResult(intent, REQ_PICK);
                } catch (Exception e) {
                    web.evaluateJavascript("window.__kidsPickFailed && window.__kidsPickFailed('no-picker')", null);
                }
            });
        }

        @JavascriptInterface
        public void shareFile(String path, String mime) {
            String id = null;
            for (Map.Entry<String, Uri> e : savedUris.entrySet()) {
                if (path != null && path.endsWith(saveNames.getOrDefault(e.getKey(), ""))) {
                    id = e.getKey();
                    break;
                }
            }
            Uri uri = id != null ? savedUris.get(id) : null;
            if (uri == null) {
                for (Uri u : savedUris.values()) {
                    uri = u;
                    break;
                }
            }
            if (uri == null) return;
            final Uri shareUri = uri;
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime == null ? "video/mp4" : mime);
                send.putExtra(Intent.EXTRA_STREAM, shareUri);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(send, "شارك الحكاية"));
            });
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                android.os.Vibrator v = (android.os.Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v == null) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(android.os.VibrationEffect.createOneShot(Math.max(5, Math.min(60, ms)), 80));
                } else {
                    v.vibrate(Math.max(5, Math.min(60, ms)));
                }
            } catch (Exception ignored) {
                // الاهتزاز رفاهية
            }
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        web.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.resumeTimers();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        for (OutputStream out : saves.values()) {
            try {
                out.close();
            } catch (IOException ignored) {
                // لا شيء
            }
        }
        saves.clear();
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
