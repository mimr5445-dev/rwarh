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

    public static native float[] nativeBuildCharacterVertices(long handle, float[] params24);
    public static native int[] nativeGetCharacterIndices(long handle, float[] params24);
    public static native float[] nativeEvaluateLipSync(long handle, String text, float timeSec, boolean loop);
    public static native int[] nativeLoadWavLipSync(long handle, byte[] wavBytes);
    public static native float[] nativeEvaluateWavLipSync(long handle, float timeSec, boolean loop);
    public static native int nativeGetBoneCount();
    public static native float[] nativeBuildSkeletonVertices(long handle, float[] params28);
    public static native int[] nativeGetSkeletonIndices(long handle, float[] params28);
    public static native byte[] nativeExportGlb(long handle, float[] params28);
    public static native byte[] nativeExportGlbColored(long handle, float[] params32, int[] colors11);
    public static native int[] nativeValidateGlb(long handle, byte[] glbBytes);

    public static native String nativeVersion();

    public static String safeVersion() {
        if (!LOADED) return "Java";
        try {
            String v = nativeVersion();
            return (v != null && !v.isEmpty()) ? v : "native";
        } catch (UnsatisfiedLinkError ignored) {
            return "Java";
        }
    }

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

    public static float[] safeBuildCharacterVertices(long handle, float[] params24) {
        if (!LOADED || handle == 0L || params24 == null) return null;
        try {
            return nativeBuildCharacterVertices(handle, params24);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static int[] safeGetCharacterIndices(long handle, float[] params24) {
        if (!LOADED || handle == 0L || params24 == null) return null;
        try {
            return nativeGetCharacterIndices(handle, params24);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static float[] safeEvaluateLipSync(long handle, String text, float timeSec, boolean loop) {
        if (!LOADED || handle == 0L) return null;
        try {
            return nativeEvaluateLipSync(handle, text != null ? text : "", timeSec, loop);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static int[] safeLoadWavLipSync(long handle, byte[] wavBytes) {
        if (!LOADED || handle == 0L || wavBytes == null) return null;
        try {
            return nativeLoadWavLipSync(handle, wavBytes);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static float[] safeEvaluateWavLipSync(long handle, float timeSec, boolean loop) {
        if (!LOADED || handle == 0L) return null;
        try {
            return nativeEvaluateWavLipSync(handle, timeSec, loop);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static int safeGetBoneCount() {
        if (!LOADED) return 20;
        try {
            return nativeGetBoneCount();
        } catch (UnsatisfiedLinkError ignored) {
            return 20;
        }
    }

    public static float[] safeBuildSkeletonVertices(long handle, float[] params28) {
        if (!LOADED || handle == 0L || params28 == null) return null;
        try {
            return nativeBuildSkeletonVertices(handle, params28);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static int[] safeGetSkeletonIndices(long handle, float[] params28) {
        if (!LOADED || handle == 0L || params28 == null) return null;
        try {
            return nativeGetSkeletonIndices(handle, params28);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static byte[] safeExportGlb(long handle, float[] params24) {
        if (!LOADED || handle == 0L || params24 == null) return null;
        try {
            return nativeExportGlb(handle, params24);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }

    public static byte[] safeExportGlbColored(long handle, float[] params32, int[] colors11) {
        if (!LOADED || handle == 0L || params32 == null) return null;
        try {
            return nativeExportGlbColored(handle, params32, colors11);
        } catch (UnsatisfiedLinkError ignored) {
            return safeExportGlb(handle, params32);
        }
    }

    public static int[] safeValidateGlb(long handle, byte[] glbBytes) {
        if (!LOADED || handle == 0L || glbBytes == null) return null;
        try {
            return nativeValidateGlb(handle, glbBytes);
        } catch (UnsatisfiedLinkError ignored) {
            return null;
        }
    }
}
