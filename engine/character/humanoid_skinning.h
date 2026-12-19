#pragma once

#include "../animation/joint_palette.h"
#include "../animation/skinning_validator.h"
#include "geometry_core.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

enum class HumanoidBoneId : uint8_t {
    Root = 0,
    Hips,
    Spine,
    Chest,
    Neck,
    Head,
    LeftShoulder,
    LeftUpperArm,
    LeftLowerArm,
    LeftHand,
    RightShoulder,
    RightUpperArm,
    RightLowerArm,
    RightHand,
    LeftUpperLeg,
    LeftLowerLeg,
    LeftFoot,
    RightUpperLeg,
    RightLowerLeg,
    RightFoot,
    Count
};

inline constexpr size_t kHumanoidBoneCount = static_cast<size_t>(HumanoidBoneId::Count);
static_assert(kHumanoidBoneCount <= rakan::JointPalette::kMaxJoints,
              "Humanoid rig must fit inside GLES3 JointPalette limit");

struct JointLimitDeg {
    Vec3 minDeg{-180.0f, -180.0f, -180.0f};
    Vec3 maxDeg{ 180.0f,  180.0f,  180.0f};

    Vec3 clamp(const Vec3& r) const {
        auto cl = [](float v, float lo, float hi) {
            return std::isfinite(v) ? std::clamp(v, lo, hi) : 0.0f;
        };
        return {
            cl(r.x, minDeg.x, maxDeg.x),
            cl(r.y, minDeg.y, maxDeg.y),
            cl(r.z, minDeg.z, maxDeg.z),
        };
    }
};

struct SkeletonProfile {
    float heightScale = 1.0f;     // [0.75..1.30]
    float shoulderScale = 1.0f;   // [0.80..1.30]
    float torsoScale = 1.0f;      // [0.80..1.25]
    float limbLengthScale = 1.0f; // [0.80..1.25]
    float waistScale = 1.0f;      // [0.75..1.35]

    void clamp() {
        auto c = [](float v, float lo, float hi) {
            return std::isfinite(v) ? std::clamp(v, lo, hi) : 1.0f;
        };
        heightScale = c(heightScale, 0.75f, 1.30f);
        shoulderScale = c(shoulderScale, 0.80f, 1.30f);
        torsoScale = c(torsoScale, 0.80f, 1.25f);
        limbLengthScale = c(limbLengthScale, 0.80f, 1.25f);
        waistScale = c(waistScale, 0.75f, 1.35f);
    }
};

inline Mat4f mat4Mul(const Mat4f& a, const Mat4f& b) {
    Mat4f out;
    out.m.fill(0.0f);
    // Column-major 4x4 multiplication
    for (int col = 0; col < 4; ++col) {
        for (int row = 0; row < 4; ++row) {
            float sum = 0.0f;
            for (int k = 0; k < 4; ++k) {
                sum += a.m[k * 4 + row] * b.m[col * 4 + k];
            }
            out.m[col * 4 + row] = sum;
        }
    }
    return out;
}

inline Mat4f mat4Trs(const Vec3& t, const Vec3& rotDeg) {
    constexpr float kDegToRad = 3.14159265359f / 180.0f;
    const float rx = rotDeg.x * kDegToRad;
    const float ry = rotDeg.y * kDegToRad;
    const float rz = rotDeg.z * kDegToRad;
    const float cx = std::cos(rx), sx = std::sin(rx);
    const float cy = std::cos(ry), sy = std::sin(ry);
    const float cz = std::cos(rz), sz = std::sin(rz);

    // R = Rz * Ry * Rx (column-major)
    Mat4f m = Mat4f::identity();
    m.m[0] = cy * cz;
    m.m[1] = cy * sz;
    m.m[2] = -sy;
    m.m[4] = sx * sy * cz - cx * sz;
    m.m[5] = sx * sy * sz + cx * cz;
    m.m[6] = sx * cy;
    m.m[8] = cx * sy * cz + sx * sz;
    m.m[9] = cx * sy * sz - sx * cz;
    m.m[10] = cx * cy;
    m.m[12] = t.x;
    m.m[13] = t.y;
    m.m[14] = t.z;
    return m;
}

inline Mat4f mat4InverseRigid(const Mat4f& a) {
    Mat4f inv = Mat4f::identity();
    // Transpose upper-left 3x3
    inv.m[0] = a.m[0]; inv.m[4] = a.m[1]; inv.m[8]  = a.m[2];
    inv.m[1] = a.m[4]; inv.m[5] = a.m[5]; inv.m[9]  = a.m[6];
    inv.m[2] = a.m[8]; inv.m[6] = a.m[9]; inv.m[10] = a.m[10];
    const float tx = a.m[12], ty = a.m[13], tz = a.m[14];
    inv.m[12] = -(inv.m[0] * tx + inv.m[4] * ty + inv.m[8]  * tz);
    inv.m[13] = -(inv.m[1] * tx + inv.m[5] * ty + inv.m[9]  * tz);
    inv.m[14] = -(inv.m[2] * tx + inv.m[6] * ty + inv.m[10] * tz);
    return inv;
}

inline Vec3 mat4TransformPoint(const Mat4f& m, const Vec3& p) {
    return {
        m.m[0] * p.x + m.m[4] * p.y + m.m[8]  * p.z + m.m[12],
        m.m[1] * p.x + m.m[5] * p.y + m.m[9]  * p.z + m.m[13],
        m.m[2] * p.x + m.m[6] * p.y + m.m[10] * p.z + m.m[14],
    };
}

inline Vec3 mat4TransformVector(const Mat4f& m, const Vec3& v) {
    return {
        m.m[0] * v.x + m.m[4] * v.y + m.m[8]  * v.z,
        m.m[1] * v.x + m.m[5] * v.y + m.m[9]  * v.z,
        m.m[2] * v.x + m.m[6] * v.y + m.m[10] * v.z,
    };
}

struct HumanoidBoneDef {
    HumanoidBoneId id = HumanoidBoneId::Root;
    std::string name;
    int32_t parentIndex = -1;
    Vec3 restLocalPos;
    JointLimitDeg limits;
    Mat4f inverseBindMatrix;
};

struct StandardHumanoidRig {
    std::string id = "rakan_standard_humanoid_20";
    SkeletonProfile profile;
    std::vector<HumanoidBoneDef> bones;

    const HumanoidBoneDef& bone(HumanoidBoneId bid) const {
        return bones.at(static_cast<size_t>(bid));
    }

    int32_t findBone(const std::string& name) const {
        for (size_t i = 0; i < bones.size(); ++i) {
            if (bones[i].name == name) return static_cast<int32_t>(i);
        }
        return -1;
    }

    bool validate() const {
        if (bones.size() != kHumanoidBoneCount || bones.size() > rakan::JointPalette::kMaxJoints) {
            return false;
        }
        for (size_t i = 0; i < bones.size(); ++i) {
            const int32_t p = bones[i].parentIndex;
            if (p < -1 || p >= static_cast<int32_t>(i)) return false;
            if (!std::isfinite(bones[i].restLocalPos.x) ||
                !std::isfinite(bones[i].restLocalPos.y) ||
                !std::isfinite(bones[i].restLocalPos.z)) {
                return false;
            }
        }
        return true;
    }

    std::array<Mat4f, kHumanoidBoneCount> computeBindWorldMatrices() const {
        std::array<Mat4f, kHumanoidBoneCount> world{};
        for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
            const Mat4f local = mat4Trs(bones[i].restLocalPos, Vec3{});
            if (bones[i].parentIndex < 0) {
                world[i] = local;
            } else {
                world[i] = mat4Mul(world[static_cast<size_t>(bones[i].parentIndex)], local);
            }
        }
        return world;
    }

    void rebuildInverseBindMatrices() {
        const auto world = computeBindWorldMatrices();
        for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
            bones[i].inverseBindMatrix = mat4InverseRigid(world[i]);
        }
    }

    bool computeSkinPalette(const std::array<Vec3, kHumanoidBoneCount>& localRotationsDeg,
                            rakan::JointPalette& outPalette,
                            const Vec3& rootOffset = {},
                            std::array<Mat4f, kHumanoidBoneCount>* outWorld = nullptr) const {
        if (!validate() || !outPalette.init(kHumanoidBoneCount)) return false;
        std::array<Mat4f, kHumanoidBoneCount> world{};
        for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
            const Vec3 clampedRot = bones[i].limits.clamp(localRotationsDeg[i]);
            Vec3 pos = bones[i].restLocalPos;
            if (i == 0) {
                pos.x += rootOffset.x;
                pos.y += rootOffset.y;
                pos.z += rootOffset.z;
            }
            const Mat4f local = mat4Trs(pos, clampedRot);
            if (bones[i].parentIndex < 0) {
                world[i] = local;
            } else {
                world[i] = mat4Mul(world[static_cast<size_t>(bones[i].parentIndex)], local);
            }
            const Mat4f skin = mat4Mul(world[i], bones[i].inverseBindMatrix);
            outPalette.set_joint(i, skin);
        }
        if (outWorld) *outWorld = world;
        return true;
    }
};

inline StandardHumanoidRig buildStandardHumanoidRig(SkeletonProfile profile = {}) {
    profile.clamp();
    const float h = profile.heightScale;
    const float sh = profile.shoulderScale;
    const float ts = profile.torsoScale;
    const float ll = profile.limbLengthScale;

    StandardHumanoidRig rig;
    rig.profile = profile;
    rig.bones.resize(kHumanoidBoneCount);

    auto set = [&](HumanoidBoneId id, const char* name, HumanoidBoneId parent, bool hasParent,
                   Vec3 restPos, Vec3 minLim, Vec3 maxLim) {
        auto& b = rig.bones[static_cast<size_t>(id)];
        b.id = id;
        b.name = name;
        b.parentIndex = hasParent ? static_cast<int32_t>(parent) : -1;
        b.restLocalPos = restPos;
        b.limits = {minLim, maxLim};
    };

    const float hipY = 0.88f * h * ll;
    set(HumanoidBoneId::Root, "root", HumanoidBoneId::Root, false, {0.0f, 0.0f, 0.0f}, {-180, -180, -180}, {180, 180, 180});
    set(HumanoidBoneId::Hips, "hips", HumanoidBoneId::Root, true, {0.0f, hipY, 0.0f}, {-45, -45, -35}, {45, 45, 35});
    set(HumanoidBoneId::Spine, "spine", HumanoidBoneId::Hips, true, {0.0f, 0.14f * h * ts, 0.0f}, {-35, -35, -25}, {45, 35, 25});
    set(HumanoidBoneId::Chest, "chest", HumanoidBoneId::Spine, true, {0.0f, 0.18f * h * ts, 0.0f}, {-25, -35, -20}, {35, 35, 20});
    set(HumanoidBoneId::Neck, "neck", HumanoidBoneId::Chest, true, {0.0f, 0.23f * h * ts, 0.0f}, {-40, -60, -35}, {40, 60, 35});
    set(HumanoidBoneId::Head, "head", HumanoidBoneId::Neck, true, {0.0f, 0.10f * h, 0.0f}, {-35, -70, -30}, {35, 70, 30});

    // Left arm
    set(HumanoidBoneId::LeftShoulder, "left_shoulder", HumanoidBoneId::Chest, true, {-0.08f * sh, 0.18f * h * ts, 0.0f}, {-20, -20, -20}, {20, 20, 25});
    set(HumanoidBoneId::LeftUpperArm, "left_upper_arm", HumanoidBoneId::LeftShoulder, true, {-0.16f * sh, -0.02f, 0.0f}, {-160, -90, -160}, {160, 90, 90});
    set(HumanoidBoneId::LeftLowerArm, "left_lower_arm", HumanoidBoneId::LeftUpperArm, true, {0.0f, -0.27f * h * ll, 0.0f}, {-145, -15, -10}, {5, 15, 10});
    set(HumanoidBoneId::LeftHand, "left_hand", HumanoidBoneId::LeftLowerArm, true, {0.0f, -0.24f * h * ll, 0.0f}, {-70, -25, -45}, {70, 25, 45});

    // Right arm
    set(HumanoidBoneId::RightShoulder, "right_shoulder", HumanoidBoneId::Chest, true, {0.08f * sh, 0.18f * h * ts, 0.0f}, {-20, -20, -25}, {20, 20, 20});
    set(HumanoidBoneId::RightUpperArm, "right_upper_arm", HumanoidBoneId::RightShoulder, true, {0.16f * sh, -0.02f, 0.0f}, {-160, -90, -90}, {160, 90, 160});
    set(HumanoidBoneId::RightLowerArm, "right_lower_arm", HumanoidBoneId::RightUpperArm, true, {0.0f, -0.27f * h * ll, 0.0f}, {-145, -15, -10}, {5, 15, 10});
    set(HumanoidBoneId::RightHand, "right_hand", HumanoidBoneId::RightLowerArm, true, {0.0f, -0.24f * h * ll, 0.0f}, {-70, -25, -45}, {70, 25, 45});

    // Left leg
    set(HumanoidBoneId::LeftUpperLeg, "left_upper_leg", HumanoidBoneId::Hips, true, {-0.10f * sh, -0.03f, 0.0f}, {-120, -45, -45}, {55, 45, 35});
    set(HumanoidBoneId::LeftLowerLeg, "left_lower_leg", HumanoidBoneId::LeftUpperLeg, true, {0.0f, -0.43f * h * ll, 0.0f}, {0, -10, -5}, {140, 10, 5});
    set(HumanoidBoneId::LeftFoot, "left_foot", HumanoidBoneId::LeftLowerLeg, true, {0.0f, -0.42f * h * ll, 0.0f}, {-35, -20, -20}, {50, 20, 20});

    // Right leg
    set(HumanoidBoneId::RightUpperLeg, "right_upper_leg", HumanoidBoneId::Hips, true, {0.10f * sh, -0.03f, 0.0f}, {-120, -45, -35}, {55, 45, 45});
    set(HumanoidBoneId::RightLowerLeg, "right_lower_leg", HumanoidBoneId::RightUpperLeg, true, {0.0f, -0.43f * h * ll, 0.0f}, {0, -10, -5}, {140, 10, 5});
    set(HumanoidBoneId::RightFoot, "right_foot", HumanoidBoneId::RightLowerLeg, true, {0.0f, -0.42f * h * ll, 0.0f}, {-35, -20, -20}, {50, 20, 20});

    rig.rebuildInverseBindMatrices();
    return rig;
}

/**
 * Automatic nearest-2-bone smooth skin binding validated via rakan::SkinningValidator.
 */
inline bool bindMeshToHumanoidRig(const CharacterMesh& mesh,
                                  const StandardHumanoidRig& rig,
                                  std::vector<rakan::VertexSkinInfluence>& outInfluences) {
    if (!rig.validate() || mesh.vertices.empty()) return false;
    const auto bindWorld = rig.computeBindWorldMatrices();
    outInfluences.resize(mesh.vertices.size());

    for (size_t vi = 0; vi < mesh.vertices.size(); ++vi) {
        const Vec3& p = mesh.vertices[vi].position;
        uint16_t best0 = 1, best1 = 2;
        float d0 = 1e30f, d1 = 1e30f;

        // Skip root (index 0) for vertex deformation binding
        for (size_t bi = 1; bi < kHumanoidBoneCount; ++bi) {
            const Vec3 bp{bindWorld[bi].m[12], bindWorld[bi].m[13], bindWorld[bi].m[14]};
            const float dx = p.x - bp.x, dy = p.y - bp.y, dz = p.z - bp.z;
            const float dist2 = dx * dx + dy * dy + dz * dz;
            if (dist2 < d0) {
                d1 = d0; best1 = best0;
                d0 = dist2; best0 = static_cast<uint16_t>(bi);
            } else if (dist2 < d1) {
                d1 = dist2; best1 = static_cast<uint16_t>(bi);
            }
        }

        const float w0 = 1.0f / (std::sqrt(d0) + 0.05f);
        const float w1 = 1.0f / (std::sqrt(d1) + 0.05f);
        rakan::VertexSkinInfluence inf;
        inf.joints[0] = best0; inf.weights[0] = w0;
        inf.joints[1] = best1; inf.weights[1] = w1;
        inf.joints[2] = 0;     inf.weights[2] = 0.0f;
        inf.joints[3] = 0;     inf.weights[3] = 0.0f;
        if (rakan::SkinningValidator::validate_and_normalize(inf, kHumanoidBoneCount) != rakan::SkinError::Ok) {
            return false;
        }
        outInfluences[vi] = inf;
    }
    return true;
}

inline bool skinVerticesCpu(const CharacterMesh& mesh,
                            const std::vector<rakan::VertexSkinInfluence>& influences,
                            const rakan::JointPalette& palette,
                            std::vector<Vertex>& outVertices) {
    if (mesh.vertices.size() != influences.size() || palette.count() == 0) return false;
    outVertices.resize(mesh.vertices.size());

    for (size_t i = 0; i < mesh.vertices.size(); ++i) {
        const Vertex& src = mesh.vertices[i];
        const auto& inf = influences[i];
        Vec3 pos{0.0f, 0.0f, 0.0f};
        Vec3 nrm{0.0f, 0.0f, 0.0f};
        for (int k = 0; k < 4; ++k) {
            const float w = inf.weights[k];
            if (w <= 0.0f) continue;
            if (inf.joints[k] >= palette.count()) return false;
            const Mat4f& m = palette.at(inf.joints[k]);
            const Vec3 tp = mat4TransformPoint(m, src.position);
            const Vec3 tn = mat4TransformVector(m, src.normal);
            pos.x += tp.x * w; pos.y += tp.y * w; pos.z += tp.z * w;
            nrm.x += tn.x * w; nrm.y += tn.y * w; nrm.z += tn.z * w;
        }
        const float nlen = std::sqrt(nrm.x * nrm.x + nrm.y * nrm.y + nrm.z * nrm.z);
        if (nlen > 1e-6f) {
            nrm.x /= nlen; nrm.y /= nlen; nrm.z /= nlen;
        } else {
            nrm = {0.0f, 1.0f, 0.0f};
        }
        if (!std::isfinite(pos.x) || !std::isfinite(pos.y) || !std::isfinite(pos.z)) return false;
        outVertices[i] = Vertex{pos, nrm, src.uv};
    }
    return true;
}

} // namespace rakan::character
