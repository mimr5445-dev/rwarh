#include "engine_api.h"

#include <new>
#include <string>

struct RakanEngine {
    std::string cache_dir;
    std::string files_dir;
    int32_t width = 0;
    int32_t height = 0;
    bool has_surface = false;
    bool running = false;
    int32_t last_trim_level = 0;
};

extern "C" {

RakanEngine* rakan_engine_create(const char* cache_dir, const char* files_dir) {
    auto* engine = new (std::nothrow) RakanEngine();
    if (!engine) return nullptr;
    if (cache_dir) engine->cache_dir = cache_dir;
    if (files_dir) engine->files_dir = files_dir;
    return engine;
}

void rakan_engine_destroy(RakanEngine* engine) {
    delete engine;
}

int32_t rakan_engine_surface_created(RakanEngine* engine, int32_t width, int32_t height) {
    if (!engine || width <= 0 || height <= 0) return RAKAN_ERR_INVALID_ARG;
    engine->width = width;
    engine->height = height;
    engine->has_surface = true;
    return RAKAN_OK;
}

int32_t rakan_engine_surface_changed(RakanEngine* engine, int32_t width, int32_t height) {
    if (!engine || width <= 0 || height <= 0) return RAKAN_ERR_INVALID_ARG;
    if (!engine->has_surface) return RAKAN_ERR_NO_SURFACE;
    engine->width = width;
    engine->height = height;
    return RAKAN_OK;
}

int32_t rakan_engine_surface_destroyed(RakanEngine* engine) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    engine->has_surface = false;
    engine->running = false;
    return RAKAN_OK;
}

int32_t rakan_engine_resume(RakanEngine* engine) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    engine->running = true;
    return RAKAN_OK;
}

int32_t rakan_engine_pause(RakanEngine* engine) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    engine->running = false;
    return RAKAN_OK;
}

int32_t rakan_engine_trim_memory(RakanEngine* engine, int32_t level) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    engine->last_trim_level = level;
    return RAKAN_OK;
}

int32_t rakan_engine_touch(RakanEngine* engine,
                           int32_t /*pointer_id*/,
                           int32_t /*action*/,
                           float /*x*/,
                           float /*y*/,
                           int64_t /*timestamp_ns*/) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    return RAKAN_OK;
}

const char* rakan_engine_version(void) {
    return "0.2.2-skeleton";
}

}  // extern "C"
