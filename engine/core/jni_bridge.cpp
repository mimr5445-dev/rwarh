#include "engine_api.h"

#ifdef __ANDROID__
#include <jni.h>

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

JNIEXPORT jstring JNICALL
Java_studio_rakanws_mobile_NativeEngineBridge_nativeVersion(
    JNIEnv* env, jclass /*clazz*/) {
    return env->NewStringUTF(rakan_engine_version());
}

}  // extern "C"
#endif  // __ANDROID__
