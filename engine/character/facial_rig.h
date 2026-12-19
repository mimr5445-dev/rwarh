#pragma once

#include "geometry_core.h"
#include "morph_rig.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string>
#include <utility>
#include <vector>

namespace rakan::character {

inline constexpr uint32_t kNeckRingSegments = 12;
inline constexpr float kNeckRingRadiusX = 0.055f;
inline constexpr float kNeckRingRadiusZ = 0.052f;
inline constexpr float kNeckSeamY = 1.43f;

struct HeadParams {
    float jawWidth = 0.0f;     // [-1..1]
    float noseLength = 0.0f;   // [-1..1]
    float noseWidth = 0.0f;    // [-1..1]
    float lipFullness = 0.0f;  // [-1..1]
    float cheekFullness = 0.0f;// [-1..1]
    float eyeSpacing = 0.0f;   // [-1..1]
    float browHeight = 0.0f;   // [-1..1]
    float chinLength = 0.0f;   // [-1..1]
    float headScale = 1.0f;    // [0.85..1.18]

    void clamp() {
        auto c = [](float v) { return std::isfinite(v) ? std::clamp(v, -1.0f, 1.0f) : 0.0f; };
        jawWidth = c(jawWidth);
        noseLength = c(noseLength);
        noseWidth = c(noseWidth);
        lipFullness = c(lipFullness);
        cheekFullness = c(cheekFullness);
        eyeSpacing = c(eyeSpacing);
        browHeight = c(browHeight);
        chinLength = c(chinLength);
        headScale = std::isfinite(headScale) ? std::clamp(headScale, 0.85f, 1.18f) : 1.0f;
    }
};

inline HeadParams makeFacePreset(const std::string& presetName) {
    if (presetName == "angular") {
        return {-0.35f, 0.35f, -0.25f, -0.15f, -0.35f, -0.10f, -0.20f, 0.35f, 1.0f};
    }
    if (presetName == "soft") {
        return {-0.10f, -0.20f, 0.10f, 0.45f, 0.55f, 0.25f, 0.35f, -0.20f, 1.02f};
    }
    if (presetName == "broad") {
        return {0.75f, 0.10f, 0.45f, 0.20f, 0.65f, 0.35f, -0.10f, 0.10f, 1.06f};
    }
    return HeadParams{}; // neutral
}

/**
 * Generates shared neck seam ring coordinates guaranteed to match between torso top
 * and head bottom so separate body/head meshes attach with zero visible crack.
 */
inline std::vector<Vec3> buildNeckSeamRing(float y = kNeckSeamY) {
    std::vector<Vec3> ring;
    ring.reserve(kNeckRingSegments);
    constexpr float kTwoPi = 6.283185307f;
    for (uint32_t i = 0; i < kNeckRingSegments; ++i) {
        const float a = kTwoPi * static_cast<float>(i) / static_cast<float>(kNeckRingSegments);
        ring.push_back(Vec3{std::cos(a) * kNeckRingRadiusX, y, std::sin(a) * kNeckRingRadiusZ});
    }
    return ring;
}

/**
 * Builds an articulated parametric head mesh sharing fixed topology across all face shapes.
 * Rings 0..7 map bottom neck seam -> jaw -> lips -> cheeks/nose -> eyes -> brow -> cranium -> crown.
 */
inline CharacterMesh buildHeadMesh(HeadParams params = {}) {
    params.clamp();
    CharacterMesh mesh;
    mesh.id = "character_head_base_v1";

    constexpr uint32_t kSegs = kNeckRingSegments;
    constexpr uint32_t kRings = 8;
    constexpr float kTwoPi = 6.283185307f;

    // (y offset above neck seam, rx, rz)
    const float profile[kRings][3] = {
        {0.000f, kNeckRingRadiusX, kNeckRingRadiusZ}, // 0: exact neck seam ring
        {0.045f, 0.068f, 0.072f},                     // 1: jaw
        {0.090f, 0.082f, 0.090f},                     // 2: lips / lower cheek
        {0.135f, 0.094f, 0.098f},                     // 3: nose / cheekbones
        {0.175f, 0.096f, 0.100f},                     // 4: eye sockets
        {0.215f, 0.094f, 0.096f},                     // 5: brow
        {0.255f, 0.080f, 0.086f},                     // 6: upper cranium
        {0.285f, 0.025f, 0.025f},                     // 7: crown cap
    };

    for (uint32_t r = 0; r < kRings; ++r) {
        for (uint32_t s = 0; s < kSegs; ++s) {
            const float a = kTwoPi * static_cast<float>(s) / static_cast<float>(kSegs);
            const float ca = std::cos(a);
            const float sa = std::sin(a);
            float x = ca * profile[r][1];
            float y = profile[r][0];
            float z = sa * profile[r][2];

            // Keep ring 0 frozen to exact neck seam ring for watertight head-body join
            if (r > 0) {
                if (r == 1) {
                    x *= (1.0f + params.jawWidth * 0.18f);
                    y -= params.chinLength * 0.012f;
                } else if (r == 2) {
                    x *= (1.0f + params.cheekFullness * 0.14f);
                    if (sa > 0.65f) z += params.lipFullness * 0.010f * sa;
                } else if (r == 3) {
                    x *= (1.0f + params.cheekFullness * 0.16f);
                    if (sa > 0.85f) {
                        z += (0.018f + params.noseLength * 0.014f);
                        x *= (1.0f + params.noseWidth * 0.25f);
                    }
                } else if (r == 4) {
                    if (sa > 0.3f) {
                        x += (ca >= 0.0f ? 1.0f : -1.0f) * params.eyeSpacing * 0.008f;
                    }
                } else if (r == 5) {
                    y += params.browHeight * 0.012f;
                }
                const float blendToSeam = (r == 1) ? 0.5f : 1.0f;
                x *= (1.0f + (params.headScale - 1.0f) * blendToSeam);
                y *= (1.0f + (params.headScale - 1.0f) * blendToSeam);
                z *= (1.0f + (params.headScale - 1.0f) * blendToSeam);
            }

            mesh.vertices.push_back(Vertex{
                Vec3{x, kNeckSeamY + y, z},
                Vec3{0.0f, 1.0f, 0.0f},
                Vec2{static_cast<float>(s) / static_cast<float>(kSegs),
                     static_cast<float>(r) / static_cast<float>(kRings - 1)},
            });
        }
    }

    for (uint32_t r = 0; r + 1 < kRings; ++r) {
        for (uint32_t s = 0; s < kSegs; ++s) {
            const uint32_t sNext = (s + 1) % kSegs;
            const uint32_t i0 = r * kSegs + s;
            const uint32_t i1 = r * kSegs + sNext;
            const uint32_t i2 = (r + 1) * kSegs + sNext;
            const uint32_t i3 = (r + 1) * kSegs + s;
            mesh.indices.push_back(i0);
            mesh.indices.push_back(i1);
            mesh.indices.push_back(i2);
            mesh.indices.push_back(i0);
            mesh.indices.push_back(i2);
            mesh.indices.push_back(i3);
        }
    }

    mesh.subMeshes.push_back(SubMesh{"head", 0, static_cast<uint32_t>(mesh.indices.size())});
    mesh.computeNormals();
    mesh.computeBounds();
    return mesh;
}

/**
 * Generates named fixed-contract facial expression morph targets for buildHeadMesh().
 */
inline std::vector<MorphTarget> buildStandardFacialMorphTargets() {
    std::vector<MorphTarget> targets;
    auto pushRingFront = [&](const std::string& name, uint32_t ring, float dxScale, float dy, float dz) {
        MorphTarget t;
        t.name = name;
        for (uint32_t s = 0; s < kNeckRingSegments; ++s) {
            const float a = 6.283185307f * static_cast<float>(s) / static_cast<float>(kNeckRingSegments);
            if (std::sin(a) > 0.25f) {
                t.deltas.push_back(MorphDelta{
                    ring * kNeckRingSegments + s,
                    Vec3{std::cos(a) * dxScale, dy, std::sin(a) * dz},
                });
            }
        }
        targets.push_back(std::move(t));
    };

    pushRingFront("expr.smile", 2, 0.010f, 0.010f, 0.004f);
    pushRingFront("expr.frown", 2, -0.005f, -0.010f, -0.002f);
    pushRingFront("expr.angry", 5, -0.008f, -0.014f, 0.004f);
    pushRingFront("expr.surprise", 5, 0.003f, 0.016f, 0.003f);
    pushRingFront("expr.sad", 5, 0.004f, 0.009f, -0.002f);
    pushRingFront("expr.jaw_open", 1, -0.003f, -0.022f, -0.006f);
    pushRingFront("expr.blink_left", 4, 0.0f, -0.010f, -0.002f);
    pushRingFront("expr.blink_right", 4, 0.0f, -0.010f, -0.002f);
    pushRingFront("expr.brow_raise", 5, 0.0f, 0.014f, 0.0f);
    pushRingFront("expr.brow_furrow", 5, -0.006f, -0.012f, 0.004f);
    return targets;
}

/**
 * Viseme channel contract (pre-requisite before audio-driven lip-sync).
 * Lip-sync itself stays disabled until these channels are tested.
 */
enum class VisemeChannel : uint8_t {
    Sil = 0, PP, FF, TH, DD, KK, CH, SS, NN, RR, AA, EE, IH, OH, OU,
    Count
};

struct VisemeState {
    std::array<float, static_cast<size_t>(VisemeChannel::Count)> weights{};

    void clear() { weights.fill(0.0f); }

    bool setWeight(VisemeChannel ch, float w) {
        const size_t idx = static_cast<size_t>(ch);
        if (idx >= weights.size() || !std::isfinite(w)) return false;
        weights[idx] = std::clamp(w, 0.0f, 1.0f);
        return true;
    }

    float totalWeight() const {
        float sum = 0.0f;
        for (float w : weights) sum += w;
        return sum;
    }
};

struct EyeAndJawState {
    float gazeYawDeg = 0.0f;     // [-30..30]
    float gazePitchDeg = 0.0f;   // [-20..20]
    float jawOpenDeg = 0.0f;     // [0..35]
    float leftLidClosed = 0.0f;  // [0..1]
    float rightLidClosed = 0.0f; // [0..1]

    void clamp() {
        auto cf = [](float v, float lo, float hi) {
            return std::isfinite(v) ? std::clamp(v, lo, hi) : lo;
        };
        gazeYawDeg = cf(gazeYawDeg, -30.0f, 30.0f);
        gazePitchDeg = cf(gazePitchDeg, -20.0f, 20.0f);
        jawOpenDeg = cf(jawOpenDeg, 0.0f, 35.0f);
        leftLidClosed = cf(leftLidClosed, 0.0f, 1.0f);
        rightLidClosed = cf(rightLidClosed, 0.0f, 1.0f);
    }
};

/**
 * Expression Controller blending multiple named expressions with weight conflict resolution
 * (blink suppresses brow-surprise widening; smile/frown mutually dampened to prevent clipping).
 */
class ExpressionController {
public:
    void setWeight(const std::string& exprName, float value) {
        const float w = std::isfinite(value) ? std::clamp(value, 0.0f, 1.0f) : 0.0f;
        for (auto& kv : rawWeights_) {
            if (kv.first == exprName) {
                kv.second = w;
                return;
            }
        }
        rawWeights_.push_back({exprName, w});
    }

    float getRawWeight(const std::string& exprName) const {
        for (const auto& kv : rawWeights_) {
            if (kv.first == exprName) return kv.second;
        }
        return 0.0f;
    }

    void setEyeAndJaw(const EyeAndJawState& state) {
        eyeJaw_ = state;
        eyeJaw_.clamp();
    }

    const EyeAndJawState& eyeAndJaw() const { return eyeJaw_; }

    std::vector<std::pair<std::string, float>> evaluateResolvedMorphWeights() const {
        float smile = getRawWeight("expr.smile");
        float frown = getRawWeight("expr.frown");
        float angry = getRawWeight("expr.angry");
        float surprise = getRawWeight("expr.surprise");
        float sad = getRawWeight("expr.sad");
        float blinkL = std::max(getRawWeight("expr.blink_left"), eyeJaw_.leftLidClosed);
        float blinkR = std::max(getRawWeight("expr.blink_right"), eyeJaw_.rightLidClosed);
        float jawOpen = std::max(getRawWeight("expr.jaw_open"), eyeJaw_.jawOpenDeg / 35.0f);
        float browRaise = getRawWeight("expr.brow_raise");
        float browFurrow = getRawWeight("expr.brow_furrow");

        // Conflict resolution: smile vs frown cancel dominant delta safely
        const float mouthConflict = std::min(smile, frown);
        smile = std::clamp(smile - mouthConflict * 0.8f, 0.0f, 1.0f);
        frown = std::clamp(frown - mouthConflict * 0.8f, 0.0f, 1.0f);

        // Conflict resolution: blink overrides extreme surprise widening
        const float maxBlink = std::max(blinkL, blinkR);
        surprise *= (1.0f - maxBlink * 0.7f);

        // Conflict resolution: brow raise vs brow furrow
        const float browConflict = std::min(browRaise, browFurrow);
        browRaise = std::clamp(browRaise - browConflict * 0.85f, 0.0f, 1.0f);
        browFurrow = std::clamp(browFurrow - browConflict * 0.85f, 0.0f, 1.0f);

        return {
            {"expr.smile", smile},
            {"expr.frown", frown},
            {"expr.angry", angry},
            {"expr.surprise", surprise},
            {"expr.sad", sad},
            {"expr.blink_left", blinkL},
            {"expr.blink_right", blinkR},
            {"expr.jaw_open", std::clamp(jawOpen, 0.0f, 1.0f)},
            {"expr.brow_raise", browRaise},
            {"expr.brow_furrow", browFurrow},
        };
    }

    void reset() {
        rawWeights_.clear();
        eyeJaw_ = EyeAndJawState{};
    }

private:
    std::vector<std::pair<std::string, float>> rawWeights_;
    EyeAndJawState eyeJaw_;
};

} // namespace rakan::character
