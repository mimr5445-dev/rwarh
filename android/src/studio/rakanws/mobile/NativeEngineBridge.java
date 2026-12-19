package studio.rakanws.mobile;

/**
 * JNI bridge to librakan_engine.so (engine/core/jni_bridge.cpp).
 * Safe to reference even when the native library is not yet bundled.
 */
public final class NativeEngineBridge {
    private static final boolean LOADED;

    static {
        boolean ok = false;
        try {
            System.loadLibrary("rakan_engine");
            ok = true;
        } catch (UnsatisfiedLinkError ignored) {
            ok = false;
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

    public static native int[] nativeCharacterStats(
        long handle, float heightScale, float shoulderScale, float distanceMeters, int qualityPreset
    );

    public static native String nativeCharacterDigest(long handle, String characterId, String displayName);

    public static native String nativeVersion();

    public static int[] safeCharacterStats(
        long handle, float heightScale, float shoulderScale, float distanceMeters, int qualityPreset
    ) {
        if (!LOADED || handle == 0L) return null;
        try {
            return nativeCharacterStats(handle, heightScale, shoulderScale, distanceMeters, qualityPreset);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static String safeCharacterDigest(long handle, String characterId, String displayName) {
        if (!LOADED || handle == 0L) return null;
        try {
            return nativeCharacterDigest(handle, characterId, displayName);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }
}
