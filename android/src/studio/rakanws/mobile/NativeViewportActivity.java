package studio.rakanws.mobile;

import android.app.Activity;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import android.view.MotionEvent;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * Initial OpenGL ES 3.0 viewport Activity forwarding lifecycle,
 * surface changes, memory trim, and touch input to NativeEngineBridge.
 */
public class NativeViewportActivity extends Activity implements GLSurfaceView.Renderer {
    private GLSurfaceView glView;
    private long engineHandle = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (NativeEngineBridge.isLoaded()) {
            engineHandle = NativeEngineBridge.nativeCreate(
                getCacheDir().getAbsolutePath(),
                getFilesDir().getAbsolutePath()
            );
        }

        glView = new GLSurfaceView(this);
        glView.setEGLContextClientVersion(3);
        glView.setRenderer(this);
        glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        setContentView(glView);
    }

    @Override
    public void onSurfaceCreated(GL10 unused, EGLConfig config) {
        GLES30.glClearColor(0.06f, 0.08f, 0.12f, 1.0f);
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
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (engineHandle != 0L) {
            int action = event.getActionMasked();
            int index = event.getActionIndex();
            int pointerId = event.getPointerId(index);
            NativeEngineBridge.nativeTouchEvent(
                engineHandle,
                pointerId,
                action,
                event.getX(index),
                event.getY(index),
                event.getEventTime() * 1_000_000L
            );
            return true;
        }
        return super.onTouchEvent(event);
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
