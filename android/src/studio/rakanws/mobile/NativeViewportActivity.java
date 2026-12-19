package studio.rakanws.mobile;

import android.app.Activity;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * Interactive OpenGL ES 3.0 viewport Activity with live touch feedback and HUD.
 */
public class NativeViewportActivity extends Activity implements GLSurfaceView.Renderer {
    private GLSurfaceView glView;
    private TextView hudText;
    private long engineHandle = 0L;
    private volatile float touchR = 0.06f;
    private volatile float touchG = 0.14f;
    private volatile float touchB = 0.30f;
    private long startTimeMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        startTimeMs = System.currentTimeMillis();

        if (NativeEngineBridge.isLoaded()) {
            engineHandle = NativeEngineBridge.nativeCreate(
                getCacheDir().getAbsolutePath(),
                getFilesDir().getAbsolutePath()
            );
        }

        FrameLayout container = new FrameLayout(this);

        glView = new GLSurfaceView(this);
        glView.setEGLContextClientVersion(3);
        glView.setRenderer(this);
        glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        container.addView(glView, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        overlay.setPadding(36, 48, 36, 24);
        overlay.setBackgroundColor(0x990a0f1e);

        TextView backBtn = new TextView(this);
        backBtn.setText("→  رجوع للاستوديوهات");
        backBtn.setTextColor(0xfff5c542);
        backBtn.setTextSize(16);
        backBtn.setPadding(0, 0, 0, 12);
        backBtn.setOnClickListener(v -> finish());
        overlay.addView(backBtn);

        hudText = new TextView(this);
        hudText.setText("محرك 3D الأصلي · OpenGL ES 3.0 · المس الشاشة لتغيير الإضاءة");
        hudText.setTextColor(0xfff8fafc);
        hudText.setTextSize(14);
        overlay.addView(hudText);

        FrameLayout.LayoutParams overlayParams = new FrameLayout.LayoutParams(-1, -2);
        overlayParams.gravity = Gravity.TOP;
        container.addView(overlay, overlayParams);

        setContentView(container);
    }

    @Override
    public void onSurfaceCreated(GL10 unused, EGLConfig config) {
        if (engineHandle != 0L) {
            NativeEngineBridge.nativeSurfaceCreated(
                engineHandle, glView.getWidth(), glView.getHeight()
            );
        }
    }

    @Override
    public void onSurfaceChanged(GL10 unused, int width, int height) {
        GLES30.glViewport(0, 0, width, height);
        if (engineHandle != 0L) {
            NativeEngineBridge.nativeSurfaceChanged(engineHandle, width, height);
        }
    }

    @Override
    public void onDrawFrame(GL10 unused) {
        float t = (System.currentTimeMillis() - startTimeMs) * 0.001f;
        float pulse = 0.06f * (float) Math.sin(t * 2.0f);
        GLES30.glClearColor(
            Math.max(0f, Math.min(1f, touchR + pulse)),
            Math.max(0f, Math.min(1f, touchG + pulse)),
            Math.max(0f, Math.min(1f, touchB + pulse * 0.5f)),
            1.0f
        );
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        float w = Math.max(1f, glView.getWidth());
        float h = Math.max(1f, glView.getHeight());
        float nx = Math.max(0f, Math.min(1f, event.getX() / w));
        float ny = Math.max(0f, Math.min(1f, event.getY() / h));
        touchR = 0.08f + nx * 0.35f;
        touchG = 0.10f + (1f - ny) * 0.45f;
        touchB = 0.25f + ny * 0.50f;

        if (hudText != null) {
            final int px = Math.round(event.getX());
            final int py = Math.round(event.getY());
            hudText.post(() -> hudText.setText(
                "OpenGL ES 3.0 · اللمس: (" + px + ", " + py + ")" +
                (engineHandle != 0L ? " · JNI متصل" : " · وضع Java التجريبي")
            ));
        }

        if (engineHandle != 0L) {
            int action = event.getActionMasked();
            int index = event.getActionIndex();
            int pointerId = event.getPointerId(index);
            NativeEngineBridge.nativeTouchEvent(
                engineHandle, pointerId, action, event.getX(index), event.getY(index),
                event.getEventTime() * 1_000_000L
            );
        }
        return true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (glView != null) glView.onResume();
        if (engineHandle != 0L) NativeEngineBridge.nativeResume(engineHandle);
    }

    @Override
    protected void onPause() {
        if (engineHandle != 0L) NativeEngineBridge.nativePause(engineHandle);
        if (glView != null) glView.onPause();
        super.onPause();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (engineHandle != 0L) NativeEngineBridge.nativeTrimMemory(engineHandle, level);
    }

    @Override
    protected void onDestroy() {
        if (engineHandle != 0L) {
            NativeEngineBridge.nativeSurfaceDestroyed(engineHandle);
            NativeEngineBridge.nativeDestroy(engineHandle);
            engineHandle = 0L;
        }
        super.onDestroy();
    }
}
