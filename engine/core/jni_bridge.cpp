#include "engine_api.h"

#ifdef __ANDROID__
#include <jni.h>
#include <vector>

extern "C" {

JNIEXPORT jlong JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeCreate(
    JNIEnv* env, jclass /*clazz*/, jstring cache_dir, jstring files_dir) {
    const char* c_cache = cache_dir ? env->GetStringUTFChars(cache_dir, nullptr) : nullptr;
    const char* c_files = files_dir ? env->GetStringUTFChars(files_dir, nullptr) : nullptr;
    RakanEngine* engine = rakan_engine_create(c_cache, c_files);
    if (c_cache) env->ReleaseStringUTFChars(cache_dir, c_cache);
    if (c_files) env->ReleaseStringUTFChars(files_dir, c_files);
    return reinterpret_cast<jlong>(engine);
}

JNIEXPORT void JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeDestroy(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle) {
    rakan_engine_destroy(reinterpret_cast<RakanEngine*>(handle));
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeSurfaceCreated(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle, jint width, jint height) {
    return rakan_engine_surface_created(reinterpret_cast<RakanEngine*>(handle), width, height);
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeSurfaceChanged(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle, jint width, jint height) {
    return rakan_engine_surface_changed(reinterpret_cast<RakanEngine*>(handle), width, height);
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeSurfaceDestroyed(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle) {
    return rakan_engine_surface_destroyed(reinterpret_cast<RakanEngine*>(handle));
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeResume(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle) {
    return rakan_engine_resume(reinterpret_cast<RakanEngine*>(handle));
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativePause(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle) {
    return rakan_engine_pause(reinterpret_cast<RakanEngine*>(handle));
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeTrimMemory(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle, jint level) {
    return rakan_engine_trim_memory(reinterpret_cast<RakanEngine*>(handle), level);
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeTouchEvent(
    JNIEnv* /*env*/, jclass /*clazz*/, jlong handle, jint pointer_id, jint action,
    jfloat x, jfloat y, jlong timestamp_ns) {
    return rakan_engine_touch(reinterpret_cast<RakanEngine*>(handle),
                              pointer_id, action, x, y, timestamp_ns);
}

JNIEXPORT jintArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeCharacterStats(
    JNIEnv* env, jclass /*clazz*/, jlong handle,
    jfloat height_scale, jfloat shoulder_scale, jfloat distance_meters, jint quality_preset) {
    jint vals[4] = {0, 0, 0, 0};
    int32_t bones = 0, tris = 0, lod = 0, valid = 0;
    const int32_t rc = rakan_engine_character_stats(
        reinterpret_cast<RakanEngine*>(handle),
        height_scale, shoulder_scale, distance_meters, quality_preset,
        &bones, &tris, &lod, &valid);
    if (rc == RAKAN_OK) {
        vals[0] = bones;
        vals[1] = tris;
        vals[2] = lod;
        vals[3] = valid;
    }
    jintArray arr = env->NewIntArray(4);
    if (arr) env->SetIntArrayRegion(arr, 0, 4, vals);
    return arr;
}

JNIEXPORT jstring JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeCharacterDigest(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jstring character_id, jstring display_name) {
    const char* cid = character_id ? env->GetStringUTFChars(character_id, nullptr) : "";
    const char* cname = display_name ? env->GetStringUTFChars(display_name, nullptr) : "";
    const char* digest = rakan_engine_character_digest(reinterpret_cast<RakanEngine*>(handle), cid, cname);
    if (character_id) env->ReleaseStringUTFChars(character_id, cid);
    if (display_name) env->ReleaseStringUTFChars(display_name, cname);
    return env->NewStringUTF(digest ? digest : "");
}

JNIEXPORT jfloatArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeBuildCharacterVertices(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloatArray paramsArr) {
    if (!paramsArr) return nullptr;
    const jsize n = env->GetArrayLength(paramsArr);
    jfloat* ptr = env->GetFloatArrayElements(paramsArr, nullptr);
    int32_t vCount = 0;
    const float* verts = nullptr;
    const int32_t rc = rakan_engine_character_build_mesh(
        reinterpret_cast<RakanEngine*>(handle), ptr, static_cast<int32_t>(n),
        &vCount, nullptr, &verts, nullptr);
    env->ReleaseFloatArrayElements(paramsArr, ptr, JNI_ABORT);
    if (rc != RAKAN_OK || !verts || vCount <= 0) return nullptr;
    const jsize totalFloats = static_cast<jsize>(vCount * 7);
    jfloatArray out = env->NewFloatArray(totalFloats);
    if (out) env->SetFloatArrayRegion(out, 0, totalFloats, verts);
    return out;
}

JNIEXPORT jintArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeGetCharacterIndices(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloatArray paramsArr) {
    if (!paramsArr) return nullptr;
    const jsize n = env->GetArrayLength(paramsArr);
    jfloat* ptr = env->GetFloatArrayElements(paramsArr, nullptr);
    int32_t iCount = 0;
    const uint32_t* idx = nullptr;
    const int32_t rc = rakan_engine_character_build_mesh(
        reinterpret_cast<RakanEngine*>(handle), ptr, static_cast<int32_t>(n),
        nullptr, &iCount, nullptr, &idx);
    env->ReleaseFloatArrayElements(paramsArr, ptr, JNI_ABORT);
    if (rc != RAKAN_OK || !idx || iCount <= 0) return nullptr;
    jintArray out = env->NewIntArray(static_cast<jsize>(iCount));
    if (out) {
        env->SetIntArrayRegion(out, 0, static_cast<jsize>(iCount), reinterpret_cast<const jint*>(idx));
    }
    return out;
}

JNIEXPORT jfloatArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeEvaluateLipSync(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jstring text, jfloat time_sec, jboolean loop) {
    const char* c_text = text ? env->GetStringUTFChars(text, nullptr) : "";
    float state[5] = {0, 0, 0, 0, 0};
    const int32_t rc = rakan_engine_character_lip_sync(
        reinterpret_cast<RakanEngine*>(handle), c_text, time_sec, loop ? 1 : 0, state);
    if (text) env->ReleaseStringUTFChars(text, c_text);
    if (rc != RAKAN_OK) return nullptr;
    jfloatArray out = env->NewFloatArray(5);
    if (out) env->SetFloatArrayRegion(out, 0, 5, state);
    return out;
}

JNIEXPORT jintArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeLoadWavLipSync(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jbyteArray wavBytes) {
    if (!wavBytes) return nullptr;
    const jsize size = env->GetArrayLength(wavBytes);
    jbyte* ptr = env->GetByteArrayElements(wavBytes, nullptr);
    int32_t info[3] = {0, 0, 0};
    rakan_engine_character_load_wav(
        reinterpret_cast<RakanEngine*>(handle), reinterpret_cast<const uint8_t*>(ptr),
        static_cast<int32_t>(size), info);
    env->ReleaseByteArrayElements(wavBytes, ptr, JNI_ABORT);
    jintArray out = env->NewIntArray(3);
    if (out) env->SetIntArrayRegion(out, 0, 3, info);
    return out;
}

JNIEXPORT jfloatArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeEvaluateWavLipSync(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloat time_sec, jboolean loop) {
    float state[6] = {0, 0, 0, 0, 0, 0};
    const int32_t rc = rakan_engine_character_eval_wav_lip_sync(
        reinterpret_cast<RakanEngine*>(handle), time_sec, loop ? 1 : 0, state);
    if (rc != RAKAN_OK) return nullptr;
    jfloatArray out = env->NewFloatArray(6);
    if (out) env->SetFloatArrayRegion(out, 0, 6, state);
    return out;
}

JNIEXPORT jint JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeGetBoneCount(JNIEnv* /*env*/, jclass /*clazz*/) {
    return rakan_engine_character_get_bone_count();
}

JNIEXPORT jfloatArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeBuildSkeletonVertices(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloatArray paramsArr) {
    if (!paramsArr) return nullptr;
    const jsize count = env->GetArrayLength(paramsArr);
    jfloat* params = env->GetFloatArrayElements(paramsArr, nullptr);
    int32_t vc = 0, ic = 0;
    const float* verts = nullptr;
    const uint32_t* idx = nullptr;
    const int32_t rc = rakan_engine_character_build_skeleton_mesh(
        reinterpret_cast<RakanEngine*>(handle), params, static_cast<int32_t>(count),
        &vc, &ic, &verts, &idx);
    env->ReleaseFloatArrayElements(paramsArr, params, JNI_ABORT);
    if (rc != RAKAN_OK || !verts || vc <= 0) return nullptr;
    const jsize floats = static_cast<jsize>(vc) * 7;
    jfloatArray out = env->NewFloatArray(floats);
    if (out) env->SetFloatArrayRegion(out, 0, floats, verts);
    return out;
}

JNIEXPORT jintArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeGetSkeletonIndices(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloatArray paramsArr) {
    if (!paramsArr) return nullptr;
    const jsize count = env->GetArrayLength(paramsArr);
    jfloat* params = env->GetFloatArrayElements(paramsArr, nullptr);
    int32_t vc = 0, ic = 0;
    const float* verts = nullptr;
    const uint32_t* idx = nullptr;
    const int32_t rc = rakan_engine_character_build_skeleton_mesh(
        reinterpret_cast<RakanEngine*>(handle), params, static_cast<int32_t>(count),
        &vc, &ic, &verts, &idx);
    env->ReleaseFloatArrayElements(paramsArr, params, JNI_ABORT);
    if (rc != RAKAN_OK || !idx || ic <= 0) return nullptr;
    jintArray out = env->NewIntArray(static_cast<jsize>(ic));
    if (out) env->SetIntArrayRegion(out, 0, static_cast<jsize>(ic),
                                   reinterpret_cast<const jint*>(idx));
    return out;
}

JNIEXPORT jbyteArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeExportGlbColored(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloatArray paramsArr, jintArray colors11Arr) {
    if (!paramsArr) return nullptr;
    const jsize n = env->GetArrayLength(paramsArr);
    jfloat* ptr = env->GetFloatArrayElements(paramsArr, nullptr);
    jint* cptr = nullptr;
    uint32_t colBuf[11] = {0};
    const uint32_t* cPtrArg = nullptr;
    if (colors11Arr && env->GetArrayLength(colors11Arr) >= 11) {
        cptr = env->GetIntArrayElements(colors11Arr, nullptr);
        for (int i = 0; i < 11; ++i) colBuf[i] = static_cast<uint32_t>(cptr[i]);
        cPtrArg = colBuf;
    }
    const uint8_t* bytes = nullptr;
    int32_t size = 0;
    const int32_t rc = rakan_engine_character_export_glb_ex(
        reinterpret_cast<RakanEngine*>(handle), ptr, static_cast<int32_t>(n), cPtrArg, &bytes, &size);
    if (cptr) env->ReleaseIntArrayElements(colors11Arr, cptr, JNI_ABORT);
    env->ReleaseFloatArrayElements(paramsArr, ptr, JNI_ABORT);
    if (rc != RAKAN_OK || !bytes || size <= 0) return nullptr;
    jbyteArray out = env->NewByteArray(static_cast<jsize>(size));
    if (out) env->SetByteArrayRegion(out, 0, static_cast<jsize>(size), reinterpret_cast<const jbyte*>(bytes));
    return out;
}

JNIEXPORT jbyteArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeExportGlb(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jfloatArray paramsArr) {
    if (!paramsArr) return nullptr;
    const jsize n = env->GetArrayLength(paramsArr);
    jfloat* ptr = env->GetFloatArrayElements(paramsArr, nullptr);
    const uint8_t* bytes = nullptr;
    int32_t size = 0;
    const int32_t rc = rakan_engine_character_export_glb(
        reinterpret_cast<RakanEngine*>(handle), ptr, static_cast<int32_t>(n), &bytes, &size);
    env->ReleaseFloatArrayElements(paramsArr, ptr, JNI_ABORT);
    if (rc != RAKAN_OK || !bytes || size <= 0) return nullptr;
    jbyteArray out = env->NewByteArray(static_cast<jsize>(size));
    if (out) env->SetByteArrayRegion(out, 0, static_cast<jsize>(size), reinterpret_cast<const jbyte*>(bytes));
    return out;
}

JNIEXPORT jintArray JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeValidateGlb(
    JNIEnv* env, jclass /*clazz*/, jlong handle, jbyteArray glbBytes) {
    if (!glbBytes) return nullptr;
    const jsize size = env->GetArrayLength(glbBytes);
    jbyte* ptr = env->GetByteArrayElements(glbBytes, nullptr);
    int32_t info[4] = {0, 0, 0, 0};
    rakan_engine_character_validate_glb(
        reinterpret_cast<RakanEngine*>(handle), reinterpret_cast<const uint8_t*>(ptr),
        static_cast<int32_t>(size), info);
    env->ReleaseByteArrayElements(glbBytes, ptr, JNI_ABORT);
    jintArray out = env->NewIntArray(4);
    if (out) env->SetIntArrayRegion(out, 0, 4, info);
    return out;
}

JNIEXPORT jstring JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeVersion(
    JNIEnv* env, jclass /*clazz*/) {
    return env->NewStringUTF(rakan_engine_version());
}

}  // extern "C"
#endif  // __ANDROID__
