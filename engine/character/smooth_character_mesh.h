#pragma once

#include "character_animation.h"
#include "facial_rig.h"
#include "geometry_core.h"
#include "humanoid_skinning.h"
#include "lip_sync.h"
#include "modular_appearance.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

/**
 * Material slot IDs packed into interleaved GLES3 vertices [px,py,pz, nx,ny,nz, matId].
 */
enum class SmoothMaterialId : uint8_t {
    Skin = 0,
    Hair = 1,
    Top = 2,
    Bottom = 3,
    Shoes = 4,
    EyeWhite = 5,
    Iris = 6,
    Brow = 7,
    MouthCavity = 8,
    Lips = 9,
    Accent = 10,
};

struct SmoothCharacterParams {
    // Body proportions
    float heightScale = 1.0f;
    float shoulderScale = 1.0f;
    float torsoScale = 1.0f;
    float limbLengthScale = 1.0f;
    float waistScale = 1.0f;
    float headScale = 1.0f;

    // Facial morphs [-1..1]
    float jawWidth = 0.0f;
    float noseLength = 0.0f;
    float noseWidth = 0.0f;
    float lipFullness = 0.0f;
    float cheekFullness = 0.0f;
    float eyeSpacing = 0.0f;
    float browHeight = 0.0f;
    float chinLength = 0.0f;
    float gazeYawDeg = 0.0f;

    // Expression & animation
    int32_t expressionId = 0; // 0=neutral, 1=smile, 2=angry, 3=blink, 4=jaw_open, 5=surprise
    int32_t hairStyle = 0;    // 0=short, 1=medium, 2=cap
    int32_t topStyle = 1;     // 0=tee, 1=jacket, 2=armor
    int32_t clipId = 0;       // 0=idle, 1=walk, 2=run, 3=wave
    float animTimeSec = 0.0f;
    float blinkAmount = 0.0f; // [0..1]

    // Lip-sync live state
    float lipSyncJawDeg = 0.0f;
    float lipSyncRound = 0.0f;
    float lipSyncSpread = 0.0f;

    void clamp() {
        auto cf = [](float v, float lo, float hi) {
            return std::isfinite(v) ? std::clamp(v, lo, hi) : (lo + hi) * 0.5f;
        };
        heightScale = cf(heightScale, 0.78f, 1.26f);
        shoulderScale = cf(shoulderScale, 0.80f, 1.30f);
        torsoScale = cf(torsoScale, 0.82f, 1.22f);
        limbLengthScale = cf(limbLengthScale, 0.82f, 1.22f);
        waistScale = cf(waistScale, 0.78f, 1.32f);
        headScale = cf(headScale, 0.86f, 1.18f);
        jawWidth = cf(jawWidth, -1.0f, 1.0f);
        noseLength = cf(noseLength, -1.0f, 1.0f);
        noseWidth = cf(noseWidth, -1.0f, 1.0f);
        lipFullness = cf(lipFullness, -1.0f, 1.0f);
        cheekFullness = cf(cheekFullness, -1.0f, 1.0f);
        eyeSpacing = cf(eyeSpacing, -1.0f, 1.0f);
        browHeight = cf(browHeight, -1.0f, 1.0f);
        chinLength = cf(chinLength, -1.0f, 1.0f);
        gazeYawDeg = cf(gazeYawDeg, -25.0f, 25.0f);
        blinkAmount = cf(blinkAmount, 0.0f, 1.0f);
        lipSyncJawDeg = cf(lipSyncJawDeg, 0.0f, 26.0f);
        lipSyncRound = cf(lipSyncRound, 0.0f, 1.0f);
        lipSyncSpread = cf(lipSyncSpread, 0.0f, 1.0f);
        hairStyle = std::clamp(hairStyle, 0, 2);
        topStyle = std::clamp(topStyle, 0, 2);
        clipId = std::clamp(clipId, 0, 3);
        expressionId = std::clamp(expressionId, 0, 5);
    }
};

struct SmoothCharacterBuffer {
    // Interleaved: [px, py, pz, nx, ny, nz, matId] (7 floats per vertex)
    std::vector<float> vertices;
    std::vector<uint32_t> indices;
    std::vector<float> vertexMatIds;
    uint32_t vertexCount() const { return static_cast<uint32_t>(vertices.size() / 7); }
    uint32_t triangleCount() const { return static_cast<uint32_t>(indices.size() / 3); }
};

namespace smooth_detail {

constexpr float kPi = 3.14159265359f;
constexpr float kTwoPi = 6.28318530718f;

inline void appendTransformedMesh(CharacterMesh& dst,
                                  std::vector<uint8_t>& matIds,
                                  const CharacterMesh& src,
                                  SmoothMaterialId mat,
                                  const Mat4f& xform) {
    const uint32_t base = static_cast<uint32_t>(dst.vertices.size());
    for (const auto& v : src.vertices) {
        Vec3 p = mat4TransformPoint(xform, v.position);
        Vec3 n = mat4TransformVector(xform, v.normal);
        const float nl = std::sqrt(n.x * n.x + n.y * n.y + n.z * n.z);
        if (nl > 1e-6f) { n.x /= nl; n.y /= nl; n.z /= nl; }
        else n = {0.0f, 1.0f, 0.0f};
        dst.vertices.push_back(Vertex{p, n, v.uv});
        matIds.push_back(static_cast<uint8_t>(mat));
    }
    for (uint32_t idx : src.indices) {
        dst.indices.push_back(base + idx);
    }
}

struct RingSpec {
    float y;
    float rx;
    float rz;
    float zOff = 0.0f;
};

inline void appendLoft(CharacterMesh& dst,
                       std::vector<uint8_t>& matIds,
                       const std::vector<RingSpec>& rings,
                       uint32_t segs,
                       SmoothMaterialId mat,
                       const Mat4f& xform,
                       bool capBottom = true,
                       bool capTop = true) {
    if (rings.size() < 2 || segs < 4) return;
    const uint32_t base = static_cast<uint32_t>(dst.vertices.size());
    std::vector<Vertex> localVerts;
    std::vector<uint32_t> localIdx;
    localVerts.reserve(rings.size() * segs + 2);

    for (size_t r = 0; r < rings.size(); ++r) {
        const auto& rs = rings[r];
        for (uint32_t s = 0; s < segs; ++s) {
            const float a = kTwoPi * static_cast<float>(s) / static_cast<float>(segs);
            const float x = std::cos(a) * rs.rx;
            const float z = std::sin(a) * rs.rz + rs.zOff;
            localVerts.push_back(Vertex{Vec3{x, rs.y, z}, Vec3{0, 1, 0},
                                        Vec2{static_cast<float>(s) / segs,
                                             static_cast<float>(r) / (rings.size() - 1)}});
        }
    }
    for (size_t r = 0; r + 1 < rings.size(); ++r) {
        for (uint32_t s = 0; s < segs; ++s) {
            const uint32_t sn = (s + 1) % segs;
            const uint32_t i0 = static_cast<uint32_t>(r * segs + s);
            const uint32_t i1 = static_cast<uint32_t>(r * segs + sn);
            const uint32_t i2 = static_cast<uint32_t>((r + 1) * segs + sn);
            const uint32_t i3 = static_cast<uint32_t>((r + 1) * segs + s);
            localIdx.push_back(i0); localIdx.push_back(i1); localIdx.push_back(i2);
            localIdx.push_back(i0); localIdx.push_back(i2); localIdx.push_back(i3);
        }
    }
    if (capBottom) {
        const uint32_t c = static_cast<uint32_t>(localVerts.size());
        localVerts.push_back(Vertex{Vec3{0.0f, rings.front().y, rings.front().zOff}, Vec3{0, -1, 0}, Vec2{0.5f, 0.0f}});
        for (uint32_t s = 0; s < segs; ++s) {
            localIdx.push_back(c);
            localIdx.push_back((s + 1) % segs);
            localIdx.push_back(s);
        }
    }
    if (capTop) {
        const uint32_t c = static_cast<uint32_t>(localVerts.size());
        const uint32_t topStart = static_cast<uint32_t>((rings.size() - 1) * segs);
        localVerts.push_back(Vertex{Vec3{0.0f, rings.back().y, rings.back().zOff}, Vec3{0, 1, 0}, Vec2{0.5f, 1.0f}});
        for (uint32_t s = 0; s < segs; ++s) {
            localIdx.push_back(c);
            localIdx.push_back(topStart + s);
            localIdx.push_back(topStart + (s + 1) % segs);
        }
    }

    // Compute smooth normals locally before transforming
    CharacterMesh tmp;
    tmp.vertices = std::move(localVerts);
    tmp.indices = std::move(localIdx);
    tmp.computeNormals();
    for (const auto& v : tmp.vertices) {
        Vec3 p = mat4TransformPoint(xform, v.position);
        Vec3 n = mat4TransformVector(xform, v.normal);
        const float nl = std::sqrt(n.x * n.x + n.y * n.y + n.z * n.z);
        if (nl > 1e-6f) { n.x /= nl; n.y /= nl; n.z /= nl; }
        else n = {0.0f, 1.0f, 0.0f};
        dst.vertices.push_back(Vertex{p, n, v.uv});
        matIds.push_back(static_cast<uint8_t>(mat));
    }
    for (uint32_t idx : tmp.indices) dst.indices.push_back(base + idx);
}

inline void appendEllipsoid(CharacterMesh& dst,
                            std::vector<uint8_t>& matIds,
                            const Vec3& center,
                            float rx, float ry, float rz,
                            uint32_t rings, uint32_t segs,
                            SmoothMaterialId mat,
                            const Mat4f& xform) {
    std::vector<RingSpec> spec;
    spec.reserve(rings + 1);
    for (uint32_t i = 0; i <= rings; ++i) {
        const float phi = -0.5f * kPi + kPi * (static_cast<float>(i) / static_cast<float>(rings));
        const float cp = std::max(0.06f, std::cos(phi));
        spec.push_back(RingSpec{std::sin(phi) * ry, cp * rx, cp * rz, 0.0f});
    }
    Mat4f t = mat4Mul(xform, mat4Trs(center, Vec3{}));
    appendLoft(dst, matIds, spec, segs, mat, t, true, true);
}

inline void appendLimbSegment(CharacterMesh& dst,
                              std::vector<uint8_t>& matIds,
                              const Vec3& topPos,
                              float length,
                              float rTop, float rMid, float rBot,
                              uint32_t segs,
                              SmoothMaterialId mat,
                              const Mat4f& boneWorld) {
    const std::vector<RingSpec> spec = {
        {topPos.y - length, rBot, rBot * 0.96f, topPos.z},
        {topPos.y - length * 0.72f, (rMid + rBot) * 0.52f, (rMid + rBot) * 0.50f, topPos.z},
        {topPos.y - length * 0.35f, rMid, rMid * 0.98f, topPos.z},
        {topPos.y - length * 0.06f, rTop, rTop * 0.96f, topPos.z},
        {topPos.y + rTop * 0.25f, rTop * 0.65f, rTop * 0.65f, topPos.z},
    };
    Mat4f shifted = mat4Mul(boneWorld, mat4Trs(Vec3{topPos.x, 0.0f, 0.0f}, Vec3{}));
    appendLoft(dst, matIds, spec, segs, mat, shifted, true, true);
}

inline void appendHairCards(CharacterMesh& dst,
                            std::vector<uint8_t>& matIds,
                            const Mat4f& headWorld,
                            const Vec3& headCenter,
                            float hs,
                            int32_t hairStyle) {
    if (hairStyle == 2) {
        // Sporty sculpted cap shell + curved front visor covering true crown (0.16..0.27*hs)
        std::vector<RingSpec> crown = {
            {headCenter.y + 0.068f * hs, 0.104f * hs, 0.110f * hs, -0.006f * hs},
            {headCenter.y + 0.108f * hs, 0.102f * hs, 0.108f * hs, -0.006f * hs},
            {headCenter.y + 0.142f * hs, 0.084f * hs, 0.090f * hs, -0.004f * hs},
            {headCenter.y + 0.162f * hs, 0.028f * hs, 0.028f * hs, -0.004f * hs},
        };
        appendLoft(dst, matIds, crown, 14, SmoothMaterialId::Top, headWorld, false, true);
        // Visor brim
        appendEllipsoid(dst, matIds, Vec3{0.0f, headCenter.y + 0.072f * hs, 0.112f * hs},
                        0.088f * hs, 0.012f * hs, 0.068f * hs, 3, 12, SmoothMaterialId::Accent, headWorld);
        return;
    }

    // Layered Hair Cards dome wrapping true cranium (crown reaches ~0.250*hs above head bone)
    std::vector<RingSpec> dome = {
        {headCenter.y + 0.060f * hs, 0.104f * hs, 0.112f * hs, -0.016f * hs},
        {headCenter.y + 0.102f * hs, 0.108f * hs, 0.116f * hs, -0.012f * hs},
        {headCenter.y + 0.142f * hs, 0.094f * hs, 0.102f * hs, -0.008f * hs},
        {headCenter.y + 0.166f * hs, 0.032f * hs, 0.034f * hs, -0.006f * hs},
    };
    appendLoft(dst, matIds, dome, 14, SmoothMaterialId::Hair, headWorld, true, true);

    // Sculpted hair cards around temples / back
    const int cardCount = (hairStyle == 1) ? 9 : 6;
    for (int i = 0; i < cardCount; ++i) {
        const float u = static_cast<float>(i) / static_cast<float>(std::max(1, cardCount - 1));
        const float ang = (u * 1.4f - 0.7f) * kPi;
        const float cx = std::sin(ang) * 0.094f * hs;
        const float cz = -std::cos(ang) * 0.094f * hs;
        const float len = (hairStyle == 1) ? 0.180f * hs : 0.085f * hs;
        const float topY = headCenter.y + 0.096f * hs;
        appendLimbSegment(dst, matIds, Vec3{cx, topY, cz}, len,
                          0.032f * hs, 0.038f * hs, 0.016f * hs, 6, SmoothMaterialId::Hair, headWorld);
    }
    // Soft bangs card across forehead
    appendEllipsoid(dst, matIds, Vec3{0.020f * hs, headCenter.y + 0.105f * hs, 0.080f * hs},
                    0.072f * hs, 0.030f * hs, 0.038f * hs, 4, 10, SmoothMaterialId::Hair, headWorld);
}

} // namespace smooth_detail

/**
 * Generates the complete smooth, skinned, articulated, morphed, lip-synced Hybrid Realistic
 * character mesh directly inside C++20 for native OpenGL ES 3.0 rendering & GLB 2.0 export.
 */
inline bool buildSmoothCharacter(SmoothCharacterParams params,
                                 CharacterMesh& outMesh,
                                 std::vector<uint8_t>& outMatIds) {
    params.clamp();
    outMesh = CharacterMesh{};
    outMesh.id = "rakan_smooth_hybrid_v2";
    outMatIds.clear();

    // Build shared 20-bone humanoid rig (MIM-222)
    SkeletonProfile sk;
    sk.heightScale = params.heightScale;
    sk.shoulderScale = params.shoulderScale;
    sk.torsoScale = params.torsoScale;
    sk.limbLengthScale = params.limbLengthScale;
    sk.waistScale = params.waistScale;
    const StandardHumanoidRig rig = buildStandardHumanoidRig(sk);

    // Evaluate live pose via AnimationPlayer-backed CharacterAnimationMixer (MIM-223)
    HumanoidPose pose;
    switch (params.clipId) {
        case 1: pose = makeWalkClip().sample(params.animTimeSec); break;
        case 2: pose = makeRunClip().sample(params.animTimeSec); break;
        case 3: pose = blendUpperBodyMask(makeIdleClip().sample(params.animTimeSec),
                                          makeWaveClip().sample(params.animTimeSec), 1.0f); break;
        default: pose = makeIdleClip().sample(params.animTimeSec); break;
    }

    rakan::JointPalette palette;
    std::array<Mat4f, kHumanoidBoneCount> world{};
    if (!rig.computeSkinPalette(pose.rotationsDeg, palette, pose.rootOffset, &world)) {
        return false;
    }

    const float h = params.heightScale;
    const float sh = params.shoulderScale;
    const float ts = params.torsoScale;
    const float ws = params.waistScale;
    const float ll = params.limbLengthScale;
    const float hs = params.headScale;

    auto boneM = [&](HumanoidBoneId id) -> Mat4f {
        return world[static_cast<size_t>(id)];
    };
    auto boneMInvBind = [&](HumanoidBoneId id) -> Mat4f {
        // Converts a bone-origin-centered mesh directly into animated world space
        return boneM(id);
    };

    const bool isArmor = (params.topStyle == 2);
    const bool isJacket = (params.topStyle == 1);
    const bool longSleeve = (params.topStyle != 0);
    const float garPad = isArmor ? 0.018f : (isJacket ? 0.010f : 0.004f);

    // 1. Pelvis & Trousers (bottom)
    {
        const std::vector<smooth_detail::RingSpec> pelvis = {
            {-0.08f * h, 0.145f * ws, 0.105f * ws, 0.0f},
            { 0.02f * h, 0.160f * ws, 0.115f * ws, 0.0f},
            { 0.12f * h, 0.148f * ws, 0.102f * ws, 0.0f},
        };
        smooth_detail::appendLoft(outMesh, outMatIds, pelvis, 14, SmoothMaterialId::Bottom, boneM(HumanoidBoneId::Hips));
        // Belt accent ring
        const std::vector<smooth_detail::RingSpec> belt = {
            {0.095f * h, 0.153f * ws, 0.107f * ws, 0.0f},
            {0.130f * h, 0.153f * ws, 0.107f * ws, 0.0f},
        };
        smooth_detail::appendLoft(outMesh, outMatIds, belt, 14, SmoothMaterialId::Accent, boneM(HumanoidBoneId::Hips), false, false);
    }

    // 2. Smooth Sculpted Torso / Garment Top
    {
        const std::vector<smooth_detail::RingSpec> torso = {
            {-0.04f * h * ts, 0.142f * ws + garPad, 0.100f * ws + garPad, 0.0f},
            { 0.08f * h * ts, 0.158f * sh + garPad, 0.110f + garPad,      0.006f},
            { 0.20f * h * ts, 0.186f * sh + garPad, 0.122f + garPad,      0.010f},
            { 0.30f * h * ts, 0.194f * sh + garPad, 0.114f + garPad,      0.004f},
            { 0.37f * h * ts, 0.145f * sh + garPad, 0.092f + garPad,      0.0f},
            { 0.41f * h * ts, kNeckRingRadiusX * hs + 0.012f, kNeckRingRadiusZ * hs + 0.012f, 0.0f},
        };
        smooth_detail::appendLoft(outMesh, outMatIds, torso, 16, SmoothMaterialId::Top, boneM(HumanoidBoneId::Spine));

        if (isJacket || isArmor) {
            // Chest armor emblem / jacket zipper strip
            smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, 0.22f * h * ts, 0.118f + garPad},
                                           isArmor ? 0.095f * sh : 0.022f,
                                           isArmor ? 0.085f * h * ts : 0.14f * h * ts,
                                           0.016f, 4, 10, SmoothMaterialId::Accent, boneM(HumanoidBoneId::Spine));
            if (isArmor) {
                // Sculpted shoulder pauldrons
                smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{-0.21f * sh, 0.33f * h * ts, 0.0f},
                                               0.082f, 0.058f, 0.080f, 4, 10, SmoothMaterialId::Accent, boneM(HumanoidBoneId::Spine));
                smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{ 0.21f * sh, 0.33f * h * ts, 0.0f},
                                               0.082f, 0.058f, 0.080f, 4, 10, SmoothMaterialId::Accent, boneM(HumanoidBoneId::Spine));
            }
        }
    }

    // 3. Legs & Sculpted Shoes
    const float thighLen = 0.43f * h * ll;
    const float shinLen = 0.40f * h * ll;
    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, thighLen,
                                     0.082f * ws, 0.072f * ws, 0.056f, 10, SmoothMaterialId::Bottom, boneM(HumanoidBoneId::LeftUpperLeg));
    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, shinLen,
                                     0.058f, 0.054f, 0.042f, 10, SmoothMaterialId::Bottom, boneM(HumanoidBoneId::LeftLowerLeg));
    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, thighLen,
                                     0.082f * ws, 0.072f * ws, 0.056f, 10, SmoothMaterialId::Bottom, boneM(HumanoidBoneId::RightUpperLeg));
    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, shinLen,
                                     0.058f, 0.054f, 0.042f, 10, SmoothMaterialId::Bottom, boneM(HumanoidBoneId::RightLowerLeg));

    // Left & Right Shoes
    smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, 0.025f, 0.052f}, 0.056f, 0.044f, 0.118f, 4, 10, SmoothMaterialId::Shoes, boneM(HumanoidBoneId::LeftFoot));
    smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, 0.025f, 0.052f}, 0.056f, 0.044f, 0.118f, 4, 10, SmoothMaterialId::Shoes, boneM(HumanoidBoneId::RightFoot));

    // 4. Arms & Hands (sleeve occludes underlying skin automatically)
    const float upperArmLen = 0.27f * h * ll;
    const float lowerArmLen = 0.24f * h * ll;
    const SmoothMaterialId foreMat = longSleeve ? SmoothMaterialId::Top : SmoothMaterialId::Skin;
    const float armRadBoost = longSleeve ? (garPad * 0.6f) : 0.0f;

    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, upperArmLen,
                                     0.056f + armRadBoost, 0.048f + armRadBoost, 0.040f + armRadBoost * 0.5f, 10,
                                     SmoothMaterialId::Top, boneM(HumanoidBoneId::LeftUpperArm));
    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, lowerArmLen,
                                     0.041f + armRadBoost * 0.5f, 0.036f + armRadBoost * 0.3f, 0.029f, 10,
                                     foreMat, boneM(HumanoidBoneId::LeftLowerArm));
    smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, -0.040f, 0.008f}, 0.032f, 0.052f, 0.020f, 4, 8, SmoothMaterialId::Skin, boneM(HumanoidBoneId::LeftHand));

    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, upperArmLen,
                                     0.056f + armRadBoost, 0.048f + armRadBoost, 0.040f + armRadBoost * 0.5f, 10,
                                     SmoothMaterialId::Top, boneM(HumanoidBoneId::RightUpperArm));
    smooth_detail::appendLimbSegment(outMesh, outMatIds, Vec3{}, lowerArmLen,
                                     0.041f + armRadBoost * 0.5f, 0.036f + armRadBoost * 0.3f, 0.029f, 10,
                                     foreMat, boneM(HumanoidBoneId::RightLowerArm));
    smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, -0.040f, 0.008f}, 0.032f, 0.052f, 0.020f, 4, 8, SmoothMaterialId::Skin, boneM(HumanoidBoneId::RightHand));

    // 5. Anatomical Neck joined to shared neck ring (MIM-221)
    {
        const std::vector<smooth_detail::RingSpec> neck = {
            {-0.02f, kNeckRingRadiusX * hs + 0.006f, kNeckRingRadiusZ * hs + 0.006f, 0.0f},
            { 0.11f * h, kNeckRingRadiusX * hs, kNeckRingRadiusZ * hs, 0.0f},
        };
        smooth_detail::appendLoft(outMesh, outMatIds, neck, 12, SmoothMaterialId::Skin, boneM(HumanoidBoneId::Neck), false, false);
    }

    // 6. Sculpted Parametric Head (reuses buildHeadMesh + Facial Morphs + ExpressionController + Lip Sync!)
    const Mat4f headW = boneMInvBind(HumanoidBoneId::Head);
    const Vec3 headCenter{0.0f, 0.10f * hs, 0.0f};
    {
        HeadParams hp;
        hp.jawWidth = params.jawWidth;
        hp.noseLength = params.noseLength;
        hp.noseWidth = params.noseWidth;
        hp.lipFullness = params.lipFullness;
        hp.cheekFullness = params.cheekFullness;
        hp.eyeSpacing = params.eyeSpacing;
        hp.browHeight = params.browHeight;
        hp.chinLength = params.chinLength;
        hp.headScale = hs;

        CharacterMesh headMesh = buildHeadMesh(hp);
        // Shift local headMesh so its neck seam sits cleanly on the head bone
        for (auto& v : headMesh.vertices) {
            v.position.y -= (kNeckSeamY + 0.035f);
        }

        // Apply ExpressionController + LipSyncController weights (MIM-221 + Lip Sync)
        ExpressionController exprCtrl;
        if (params.expressionId == 1) exprCtrl.setWeight("expr.smile", 0.90f);
        if (params.expressionId == 2) { exprCtrl.setWeight("expr.angry", 0.95f); exprCtrl.setWeight("expr.brow_furrow", 0.85f); }
        if (params.expressionId == 3) { exprCtrl.setWeight("expr.blink_left", 1.0f); exprCtrl.setWeight("expr.blink_right", 1.0f); }
        if (params.expressionId == 4) exprCtrl.setWeight("expr.jaw_open", 0.85f);
        if (params.expressionId == 5) { exprCtrl.setWeight("expr.surprise", 0.95f); exprCtrl.setWeight("expr.brow_raise", 0.90f); exprCtrl.setWeight("expr.jaw_open", 0.45f); }

        EyeAndJawState ej;
        ej.leftLidClosed = params.blinkAmount;
        ej.rightLidClosed = params.blinkAmount;
        ej.jawOpenDeg = params.lipSyncJawDeg;
        exprCtrl.setEyeAndJaw(ej);

        const auto targets = buildStandardFacialMorphTargets();
        const auto resolved = exprCtrl.evaluateResolvedMorphWeights();
        applyMorphTargets(headMesh, targets, resolved);
        headMesh.computeNormals();

        smooth_detail::appendTransformedMesh(outMesh, outMatIds, headMesh, SmoothMaterialId::Skin, headW);

        // Ears (smooth side ellipsoids)
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{-0.098f * hs, headCenter.y + 0.01f * hs, -0.005f},
                                       0.016f * hs, 0.034f * hs, 0.022f * hs, 4, 8, SmoothMaterialId::Skin, headW);
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{ 0.098f * hs, headCenter.y + 0.01f * hs, -0.005f},
                                       0.016f * hs, 0.034f * hs, 0.022f * hs, 4, 8, SmoothMaterialId::Skin, headW);

        // Sculpted Nose bridge & tip (aligned to headMesh ring 3: y ~ 0.100*hs)
        smooth_detail::appendEllipsoid(outMesh, outMatIds,
                                       Vec3{0.0f, headCenter.y + 0.004f * hs, (0.106f + params.noseLength * 0.012f) * hs},
                                       (0.015f + params.noseWidth * 0.005f) * hs,
                                       0.028f * hs,
                                       (0.024f + params.noseLength * 0.012f) * hs,
                                       4, 8, SmoothMaterialId::Skin, headW);

        // Eyes aligned to headMesh ring 4 (y ~ 0.140*hs) with invariant topology
        const float eyeX = 0.038f * hs * (1.0f + params.eyeSpacing * 0.22f);
        const float eyeY = headCenter.y + 0.040f * hs;
        const float eyeZ = 0.094f * hs;
        const float lidClose = std::max(params.blinkAmount, params.expressionId == 3 ? 1.0f : 0.0f);
        const float gazeX = (params.gazeYawDeg / 25.0f) * 0.006f * hs;
        const float irisVis = std::max(0.10f, 1.0f - lidClose * 0.90f);

        // Sclera
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{-eyeX, eyeY, eyeZ},
                                       0.017f * hs, 0.013f * hs * irisVis, 0.012f * hs, 4, 8, SmoothMaterialId::EyeWhite, headW);
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{ eyeX, eyeY, eyeZ},
                                       0.017f * hs, 0.013f * hs * irisVis, 0.012f * hs, 4, 8, SmoothMaterialId::EyeWhite, headW);
        // Iris / pupil (always emitted for invariant topology, shrinks smoothly on blink)
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{-eyeX + gazeX, eyeY, eyeZ + (lidClose < 0.8f ? 0.008f : -0.004f) * hs},
                                       0.009f * hs, 0.009f * hs * irisVis, 0.007f * hs, 3, 8, SmoothMaterialId::Iris, headW);
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{ eyeX + gazeX, eyeY, eyeZ + (lidClose < 0.8f ? 0.008f : -0.004f) * hs},
                                       0.009f * hs, 0.009f * hs * irisVis, 0.007f * hs, 3, 8, SmoothMaterialId::Iris, headW);

        // Eyebrows (animated by browHeight & expression)
        const float browYOff = (params.browHeight * 0.010f +
                               (params.expressionId == 5 ? 0.012f : 0.0f) +
                               (params.expressionId == 2 ? -0.008f : 0.0f)) * hs;
        const float browTilt = (params.expressionId == 2) ? 18.0f : (params.expressionId == 1 ? -6.0f : 0.0f);
        Mat4f browL = mat4Mul(headW, mat4Trs(Vec3{-eyeX, eyeY + 0.025f * hs + browYOff, eyeZ + 0.006f * hs}, Vec3{0, 0, -browTilt}));
        Mat4f browR = mat4Mul(headW, mat4Trs(Vec3{ eyeX, eyeY + 0.025f * hs + browYOff, eyeZ + 0.006f * hs}, Vec3{0, 0,  browTilt}));
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{}, 0.023f * hs, 0.006f * hs, 0.007f * hs, 2, 6, SmoothMaterialId::Brow, browL);
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{}, 0.023f * hs, 0.006f * hs, 0.007f * hs, 2, 6, SmoothMaterialId::Brow, browR);

        // Articulated Lips & Mouth Cavity (invariant topology, opens smoothly with Lip Sync!)
        const float exprOpen = (params.expressionId == 4) ? 0.78f : (params.expressionId == 5 ? 0.42f : 0.0f);
        const float open01 = std::clamp(std::max(exprOpen, params.lipSyncJawDeg / 26.0f), 0.0f, 1.0f);
        const float smileSpread = (params.expressionId == 1) ? 0.35f : 0.0f;
        const float mouthW = (0.032f + params.lipSyncSpread * 0.012f + smileSpread * 0.012f - params.lipSyncRound * 0.012f) * hs;
        const float lipThick = (0.007f + std::max(0.0f, params.lipFullness) * 0.004f) * hs;
        const float mouthY = headCenter.y - 0.045f * hs;
        const float mouthZ = 0.090f * hs;
        const float gap = open01 * 0.017f * hs;

        // Upper lip
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, mouthY + lipThick * 0.55f + gap * 0.3f, mouthZ + 0.005f * hs},
                                       mouthW, lipThick, 0.012f * hs, 3, 8, SmoothMaterialId::Lips, headW);
        // Lower lip
        smooth_detail::appendEllipsoid(outMesh, outMatIds, Vec3{0.0f, mouthY - lipThick * 0.55f - gap, mouthZ + 0.004f * hs},
                                       mouthW * 0.92f, lipThick * 1.15f, 0.013f * hs, 3, 8, SmoothMaterialId::Lips, headW);
        // Mouth interior cavity (always emitted; tucks behind lips when closed)
        smooth_detail::appendEllipsoid(outMesh, outMatIds,
                                       Vec3{0.0f, mouthY - gap * 0.35f, mouthZ + (open01 > 0.06f ? -0.001f : -0.014f) * hs},
                                       mouthW * 0.78f, gap * 0.75f + 0.003f * hs, 0.010f * hs, 3, 8, SmoothMaterialId::MouthCavity, headW);

        // Hair Cards (short / medium / cap)
        smooth_detail::appendHairCards(outMesh, outMatIds, headW, headCenter, hs, params.hairStyle);
    }

    outMesh.subMeshes.push_back(SubMesh{"smooth_character", 0, static_cast<uint32_t>(outMesh.indices.size())});
    outMesh.computeBounds();
    return outMesh.validate().valid;
}

inline bool buildSmoothCharacterBuffer(const SmoothCharacterParams& params,
                                       SmoothCharacterBuffer& outBuf,
                                       bool includeIndices = true) {
    CharacterMesh mesh;
    std::vector<uint8_t> matIds;
    if (!buildSmoothCharacter(params, mesh, matIds)) return false;

    outBuf.vertices.resize(mesh.vertices.size() * 7u);
    for (size_t i = 0; i < mesh.vertices.size(); ++i) {
        const auto& v = mesh.vertices[i];
        const size_t o = i * 7u;
        outBuf.vertices[o + 0] = v.position.x;
        outBuf.vertices[o + 1] = v.position.y;
        outBuf.vertices[o + 2] = v.position.z;
        outBuf.vertices[o + 3] = v.normal.x;
        outBuf.vertices[o + 4] = v.normal.y;
        outBuf.vertices[o + 5] = v.normal.z;
        outBuf.vertices[o + 6] = static_cast<float>(matIds[i]);
    }
    if (includeIndices) {
        outBuf.indices = std::move(mesh.indices);
    }
    return true;
}

} // namespace rakan::character
