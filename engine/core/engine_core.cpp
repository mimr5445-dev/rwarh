#include "engine_api.h"

#include "character/character_lod.h"
#include "character/facial_rig.h"
#include "character/humanoid_skinning.h"
#include "character/rkc_container.h"

#include <algorithm>
#include <new>
#include <string>

struct RakanEngine {
    std::string cache_dir;
    std::string files_dir;
    std::string last_digest;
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

int32_t rakan_engine_character_stats(RakanEngine* engine,
                                     float height_scale,
                                     float shoulder_scale,
                                     float distance_meters,
                                     int32_t quality_preset,
                                     int32_t* out_bones,
                                     int32_t* out_triangles,
                                     int32_t* out_lod,
                                     int32_t* out_rig_valid) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    using namespace rakan::character;
    SkeletonProfile profile;
    profile.heightScale = height_scale;
    profile.shoulderScale = shoulder_scale;
    const StandardHumanoidRig rig = buildStandardHumanoidRig(profile);
    const CharacterMesh body = buildBaseHumanoidMesh();
    const CharacterMesh head = buildHeadMesh(HeadParams{});
    const int32_t q = std::clamp(quality_preset, 0, 3);
    const uint8_t lod = selectLod(std::max(0.1f, distance_meters), static_cast<QualityPreset>(q));

    std::vector<rakan::VertexSkinInfluence> influences;
    const bool rigOk = rig.validate() && bindMeshToHumanoidRig(body, rig, influences);

    if (out_bones) *out_bones = static_cast<int32_t>(rig.bones.size());
    if (out_triangles) *out_triangles = static_cast<int32_t>(body.triangleCount() + head.triangleCount());
    if (out_lod) *out_lod = static_cast<int32_t>(lod);
    if (out_rig_valid) *out_rig_valid = rigOk ? 1 : 0;
    return RAKAN_OK;
}

const char* rakan_engine_character_digest(RakanEngine* engine,
                                          const char* character_id,
                                          const char* display_name) {
    if (!engine || !character_id || !display_name) return "";
    using namespace rakan::character;
    RkcManifest m;
    m.schemaVersion = kCharacterSchemaVersion;
    m.characterId = character_id;
    m.displayName = display_name;
    m.assetHashes = {"rakan_base_humanoid_v1", "rakan_standard_humanoid_20"};
    engine->last_digest = computeSimpleIntegrityHash(m);
    return engine->last_digest.c_str();
}

const char* rakan_engine_version(void) {
    return "20.0.0-hybrid";
}

}  // extern "C"
