#pragma once

#include <cstdint>

extern "C" {

enum RakanResult : int32_t {
    RAKAN_OK = 0,
    RAKAN_ERR_INVALID_ARG = -1,
    RAKAN_ERR_INVALID_STATE = -2,
    RAKAN_ERR_NO_SURFACE = -3,
};

struct RakanEngine;

RakanEngine* rakan_engine_create(const char* cache_dir, const char* files_dir);
void rakan_engine_destroy(RakanEngine* engine);

int32_t rakan_engine_surface_created(RakanEngine* engine, int32_t width, int32_t height);
int32_t rakan_engine_surface_changed(RakanEngine* engine, int32_t width, int32_t height);
int32_t rakan_engine_surface_destroyed(RakanEngine* engine);

int32_t rakan_engine_resume(RakanEngine* engine);
int32_t rakan_engine_pause(RakanEngine* engine);
int32_t rakan_engine_trim_memory(RakanEngine* engine, int32_t level);

int32_t rakan_engine_touch(RakanEngine* engine,
                           int32_t pointer_id,
                           int32_t action,
                           float x,
                           float y,
                           int64_t timestamp_ns);

const char* rakan_engine_version(void);

}  // extern "C"
