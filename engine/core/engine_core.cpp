#include "engine_api.h"

#include "character/character_lod.h"
#include "character/facial_rig.h"
#include "character/glb_character_bridge.h"
#include "character/humanoid_skinning.h"
#include "character/lip_sync.h"
#include "character/rkc_container.h"
#include "character/smooth_character_mesh.h"
#include "character/wav_lip_sync.h"

#include <algorithm>
#include <cstring>
#include <new>
#include <string>
#include <vector>

struct RakanEngine {
    std::string cache_dir;
    std::string files_dir;
    std::string last_digest;
    std::string last_script;
    rakan::character::LipSyncController lip_sync;
    rakan::character::WavLipSyncAnalyzer wav_lip_sync;
    rakan::character::SmoothCharacterBuffer smooth_buf;
    rakan::character::SmoothCharacterBuffer rig_buf;
    std::vector<uint8_t> last_glb;
    int32_t width = 0;
    int32_t height = 0;
    bool has_surface = false;
    bool running = false;
    int32_t last_trim_level = 0;
};

namespace {
rakan::character::SmoothCharacterParams unpackSmoothParams(const float* p, int32_t n) {
    rakan::character::SmoothCharacterParams s;
    if (!p || n <= 0) return s;
    auto get = [&](int idx, float def) { return (idx < n) ? p[idx] : def; };
    s.heightScale     = get(0, 1.0f);
    s.shoulderScale   = get(1, 1.0f);
    s.torsoScale      = get(2, 1.0f);
    s.limbLengthScale = get(3, 1.0f);
    s.waistScale      = get(4, 1.0f);
    s.headScale       = get(5, 1.0f);
    s.jawWidth        = get(6, 0.0f);
    s.noseLength      = get(7, 0.0f);
    s.noseWidth       = get(8, 0.0f);
    s.lipFullness     = get(9, 0.0f);
    s.cheekFullness   = get(10, 0.0f);
    s.eyeSpacing      = get(11, 0.0f);
    s.browHeight      = get(12, 0.0f);
    s.chinLength      = get(13, 0.0f);
    s.gazeYawDeg      = get(14, 0.0f);
    s.expressionId    = static_cast<int32_t>(get(15, 0.0f));
    s.hairStyle       = static_cast<int32_t>(get(16, 0.0f));
    s.topStyle        = static_cast<int32_t>(get(17, 1.0f));
    s.clipId          = static_cast<int32_t>(get(18, 0.0f));
    s.animTimeSec     = get(19, 0.0f);
    s.blinkAmount     = get(20, 0.0f);
    s.lipSyncJawDeg   = get(21, 0.0f);
    s.lipSyncRound    = get(22, 0.0f);
    s.lipSyncSpread   = get(23, 0.0f);
    s.accessoryId     = static_cast<int32_t>(get(24, 0.0f));
    s.windStrength    = get(25, 0.35f);
    s.physicsDamping  = get(26, 0.55f);
    s.lookAtYawDeg    = get(27, 0.0f);
    s.spinePitchDeg   = get(28, 0.0f);
    s.leftArmRaiseDeg = get(29, 0.0f);
    s.rightArmRaiseDeg= get(30, 0.0f);
    s.jawOpenOverrideDeg = get(31, 0.0f);
    s.elbowBendDeg     = get(32, 0.0f);
    s.headTiltDeg      = get(33, 0.0f);
    s.shoulderShrugDeg = get(34, 0.0f);
    s.kneeSquatDeg     = get(35, 0.0f);
    s.clamp();
    return s;
}
} // namespace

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
    SmoothCharacterParams sp;
    sp.heightScale = height_scale;
    sp.shoulderScale = shoulder_scale;
    CharacterMesh smooth;
    std::vector<uint8_t> matIds;
    const bool builtOk = buildSmoothCharacter(sp, smooth, matIds);

    SkeletonProfile profile;
    profile.heightScale = height_scale;
    profile.shoulderScale = shoulder_scale;
    const StandardHumanoidRig rig = buildStandardHumanoidRig(profile);
    const int32_t q = std::clamp(quality_preset, 0, 3);
    const uint8_t lod = selectLod(std::max(0.1f, distance_meters), static_cast<QualityPreset>(q));

    if (out_bones) *out_bones = static_cast<int32_t>(rig.bones.size());
    if (out_triangles) *out_triangles = builtOk ? static_cast<int32_t>(smooth.triangleCount()) : 0;
    if (out_lod) *out_lod = static_cast<int32_t>(lod);
    if (out_rig_valid) *out_rig_valid = (rig.validate() && builtOk) ? 1 : 0;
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
    m.assetHashes = {"rakan_smooth_hybrid_v2", "rakan_standard_humanoid_20"};
    engine->last_digest = computeSimpleIntegrityHash(m);
    return engine->last_digest.c_str();
}

int32_t rakan_engine_character_build_mesh(RakanEngine* engine,
                                          const float* params_22,
                                          int32_t params_count,
                                          int32_t* out_vertex_count,
                                          int32_t* out_index_count,
                                          const float** out_vertices,
                                          const uint32_t** out_indices) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    const auto sp = unpackSmoothParams(params_22, params_count);
    if (!rakan::character::buildSmoothCharacterBuffer(sp, engine->smooth_buf, out_indices != nullptr)) {
        return RAKAN_ERR_INVALID_STATE;
    }
    if (out_vertex_count) *out_vertex_count = static_cast<int32_t>(engine->smooth_buf.vertexCount());
    if (out_index_count) *out_index_count = static_cast<int32_t>(engine->smooth_buf.indices.size());
    if (out_vertices) *out_vertices = engine->smooth_buf.vertices.data();
    if (out_indices) *out_indices = engine->smooth_buf.indices.data();
    return RAKAN_OK;
}

int32_t rakan_engine_character_lip_sync(RakanEngine* engine,
                                        const char* utf8_text,
                                        float time_sec,
                                        int32_t loop,
                                        float* out_state_5) {
    if (!engine || !out_state_5) return RAKAN_ERR_INVALID_ARG;
    const std::string script = utf8_text ? std::string(utf8_text) : std::string();
    if (script != engine->last_script) {
        engine->last_script = script;
        engine->lip_sync.setTextScript(engine->last_script, 9.5f);
    }
    const auto f = engine->lip_sync.evaluateAt(time_sec, loop != 0);
    out_state_5[0] = f.jawOpenDeg;
    out_state_5[1] = f.lipRound;
    out_state_5[2] = f.lipSpread;
    out_state_5[3] = static_cast<float>(f.dominant);
    out_state_5[4] = f.speaking ? 1.0f : 0.0f;
    return RAKAN_OK;
}

int32_t rakan_engine_character_load_wav(RakanEngine* engine,
                                        const uint8_t* wav_bytes,
                                        int32_t size,
                                        int32_t* out_info_3) {
    if (!engine || !out_info_3) return RAKAN_ERR_INVALID_ARG;
    out_info_3[0] = 0;
    out_info_3[1] = 0;
    out_info_3[2] = 0;
    if (!wav_bytes || size < 44) return RAKAN_ERR_INVALID_ARG;
    const bool ok = engine->wav_lip_sync.loadWavBytes(wav_bytes, static_cast<size_t>(size));
    out_info_3[0] = ok ? 1 : 0;
    out_info_3[1] = static_cast<int32_t>(engine->wav_lip_sync.frameCount());
    out_info_3[2] = static_cast<int32_t>(engine->wav_lip_sync.durationSec() * 1000.0f);
    return RAKAN_OK;
}

int32_t rakan_engine_character_eval_wav_lip_sync(RakanEngine* engine,
                                                 float time_sec,
                                                 int32_t loop,
                                                 float* out_state_6) {
    if (!engine || !out_state_6) return RAKAN_ERR_INVALID_ARG;
    const auto f = engine->wav_lip_sync.evaluateAt(time_sec, loop != 0);
    out_state_6[0] = f.jawOpenDeg;
    out_state_6[1] = f.lipRound;
    out_state_6[2] = f.lipSpread;
    out_state_6[3] = static_cast<float>(f.dominant);
    out_state_6[4] = f.speaking ? 1.0f : 0.0f;
    out_state_6[5] = engine->wav_lip_sync.rmsAt(time_sec, loop != 0);
    return RAKAN_OK;
}

int32_t rakan_engine_character_get_bone_count(void) {
    return static_cast<int32_t>(rakan::character::kExtendedBoneCount);
}

int32_t rakan_engine_character_build_skeleton_mesh(RakanEngine* engine,
                                                   const float* params_28,
                                                   int32_t params_count,
                                                   int32_t* out_vertex_count,
                                                   int32_t* out_index_count,
                                                   const float** out_vertices,
                                                   const uint32_t** out_indices) {
    if (!engine) return RAKAN_ERR_INVALID_ARG;
    const auto sp = unpackSmoothParams(params_28, params_count);
    if (!rakan::character::buildSkeletonRig36Buffer(sp, engine->rig_buf)) {
        return RAKAN_ERR_INVALID_STATE;
    }
    if (out_vertex_count) *out_vertex_count = static_cast<int32_t>(engine->rig_buf.vertexCount());
    if (out_index_count) *out_index_count = static_cast<int32_t>(engine->rig_buf.indices.size());
    if (out_vertices) *out_vertices = engine->rig_buf.vertices.data();
    if (out_indices) *out_indices = engine->rig_buf.indices.data();
    return RAKAN_OK;
}

int32_t rakan_engine_character_export_glb_ex(RakanEngine* engine,
                                             const float* params_32,
                                             int32_t params_count,
                                             const uint32_t* mat_colors_argb_11,
                                             const uint8_t** out_bytes,
                                             int32_t* out_size) {
    if (!engine || !out_bytes || !out_size) return RAKAN_ERR_INVALID_ARG;
    auto sp = unpackSmoothParams(params_32, params_count);
    // Export strictly in bind/rest pose so inverseBindMatrices match mesh vertices cleanly
    sp.clipId = 0;
    sp.animTimeSec = 0.0f;
    sp.windStrength = 0.0f;
    sp.lookAtYawDeg = 0.0f;
    sp.spinePitchDeg = 0.0f;
    sp.leftArmRaiseDeg = 0.0f;
    sp.rightArmRaiseDeg = 0.0f;
    sp.jawOpenOverrideDeg = 0.0f;
    sp.elbowBendDeg = 0.0f;
    sp.headTiltDeg = 0.0f;
    sp.shoulderShrugDeg = 0.0f;
    sp.kneeSquatDeg = 0.0f;
    rakan::character::CharacterMesh mesh;
    std::vector<uint8_t> matIds;
    if (!rakan::character::buildSmoothCharacter(sp, mesh, matIds)) {
        return RAKAN_ERR_INVALID_STATE;
    }
    rakan::character::SkeletonProfile sk;
    sk.heightScale = sp.heightScale;
    sk.shoulderScale = sp.shoulderScale;
    sk.torsoScale = sp.torsoScale;
    sk.limbLengthScale = sp.limbLengthScale;
    sk.waistScale = sp.waistScale;
    const auto defs36 = rakan::character::buildExtendedRig36(sk);
    const bool isArmor = (sp.topStyle == 2);
    if (!rakan::character::exportRiggedGlb(mesh, defs36, engine->last_glb, &matIds, mat_colors_argb_11, isArmor)) {
        return RAKAN_ERR_INVALID_STATE;
    }
    *out_bytes = engine->last_glb.data();
    *out_size = static_cast<int32_t>(engine->last_glb.size());
    return RAKAN_OK;
}

int32_t rakan_engine_character_export_glb(RakanEngine* engine,
                                          const float* params_22,
                                          int32_t params_count,
                                          const uint8_t** out_bytes,
                                          int32_t* out_size) {
    return rakan_engine_character_export_glb_ex(engine, params_22, params_count, nullptr, out_bytes, out_size);
}

int32_t rakan_engine_character_validate_glb(RakanEngine* engine,
                                            const uint8_t* data,
                                            int32_t size,
                                            int32_t* out_info_4) {
    if (!engine || !out_info_4) return RAKAN_ERR_INVALID_ARG;
    out_info_4[0] = 0;
    out_info_4[1] = 0;
    out_info_4[2] = 0;
    out_info_4[3] = 0;
    if (!data || size < 12) return RAKAN_ERR_INVALID_ARG;

    uint32_t version = 0;
    std::memcpy(&version, data + 4, 4);
    std::string_view jsonView;
    const uint8_t* binPtr = nullptr;
    size_t binSize = 0;
    rakan::GlbImportReport rep;
    const bool ok = rakan::GlbParser::extract_chunks(
        data, static_cast<size_t>(size), jsonView, binPtr, binSize, rep);
    out_info_4[0] = ok && rep.ok() ? 1 : 0;
    out_info_4[1] = static_cast<int32_t>(version);
    out_info_4[2] = static_cast<int32_t>(jsonView.size());
    out_info_4[3] = static_cast<int32_t>(binSize);
    return RAKAN_OK;
}

const char* rakan_engine_version(void) {
    return "25.0.0-hybrid";
}

}  // extern "C"
