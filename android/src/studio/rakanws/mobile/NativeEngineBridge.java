package studio.rakanws.mobile;

import android.util.Log;

/**
 * JNI bridge to librakan_engine.so (engine/core/jni_bridge.cpp).
 * Safe to reference even when the native library is not yet bundled.
 */
public final class NativeEngineBridge {
    private static final String TAG = "NativeEngineBridge";
    private static final boolean LOADED;

    static {
        boolean ok = false;
        try {
            System.loadLibrary("rakan_engine");
            ok = true;
            Log.i(TAG, "librakan_engine.so loaded successfully; version=" + nativeVersion());
        } catch (UnsatisfiedLinkError e) {
            ok = false;
            Log.e(TAG, "Failed to load librakan_engine.so — native engine unavailable", e);
        }
        LOADED = ok;
    }

    private NativeEngineBridge() {}

    public static boolean isLoaded() {
        return LOADED;
    }

    public static native long nativeCreate(String cacheDir, String filesDir);
    public static native void nativeDestroy(long handle);

    public static native int nativeSurfaceCreated(long handle, int width, int height);
    public static native int nativeSurfaceChanged(long handle, int width, int height);
    public static native int nativeSurfaceDestroyed(long handle);

    public static native int nativeResume(long handle);
    public static native int nativePause(long handle);
    public static native int nativeTrimMemory(long handle, int level);

    public static native int nativeTouchEvent(
        long handle, int pointerId, int action, float x, float y, long timestampNs
    );

    public static native String nativeVersion();
}
