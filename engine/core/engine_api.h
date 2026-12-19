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

int32_t rakan_engine_character_stats(RakanEngine* engine,
                                     float height_scale,
                                     float shoulder_scale,
                                     float distance_meters,
                                     int32_t quality_preset,
                                     int32_t* out_bones,
                                     int32_t* out_triangles,
                                     int32_t* out_lod,
                                     int32_t* out_rig_valid);

const char* rakan_engine_character_digest(RakanEngine* engine,
                                          const char* character_id,
                                          const char* display_name);

int32_t rakan_engine_character_build_mesh(RakanEngine* engine,
                                          const float* params_22,
                                          int32_t params_count,
                                          int32_t* out_vertex_count,
                                          int32_t* out_index_count,
                                          const float** out_vertices,
                                          const uint32_t** out_indices);

int32_t rakan_engine_character_lip_sync(RakanEngine* engine,
                                        const char* utf8_text,
                                        float time_sec,
                                        int32_t loop,
                                        float* out_state_5);

int32_t rakan_engine_character_load_wav(RakanEngine* engine,
                                        const uint8_t* wav_bytes,
                                        int32_t size,
                                        int32_t* out_info_3);

int32_t rakan_engine_character_eval_wav_lip_sync(RakanEngine* engine,
                                                 float time_sec,
                                                 int32_t loop,
                                                 float* out_state_6);

int32_t rakan_engine_character_get_bone_count(void);

int32_t rakan_engine_character_build_skeleton_mesh(RakanEngine* engine,
                                                   const float* params_28,
                                                   int32_t param_count,
                                                   int32_t* out_vertex_count,
                                                   int32_t* out_index_count,
                                                   const float** out_vertices,
                                                   const uint32_t** out_indices);

int32_t rakan_engine_character_export_glb(RakanEngine* engine,
                                          const float* params_22,
                                          int32_t params_count,
                                          const uint8_t** out_bytes,
                                          int32_t* out_size);

int32_t rakan_engine_character_export_glb_ex(RakanEngine* engine,
                                             const float* params_32,
                                             int32_t params_count,
                                             const uint32_t* mat_colors_argb_11,
                                             const uint8_t** out_bytes,
                                             int32_t* out_size);

int32_t rakan_engine_character_validate_glb(RakanEngine* engine,
                                            const uint8_t* data,
                                            int32_t size,
                                            int32_t* out_info_4);

const char* rakan_engine_version(void);

}  // extern "C"
