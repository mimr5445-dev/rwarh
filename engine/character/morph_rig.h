#pragma once

#include "character/geometry_core.h"

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

struct MorphDelta {
    uint32_t vertexIndex = 0;
    Vec3 positionOffset;
};

struct MorphTarget {
    std::string name; // e.g. "body.height", "face.smile", "face.jaw_open"
    std::vector<MorphDelta> deltas;
};

inline void applyMorphTargets(CharacterMesh& mesh,
                              const std::vector<MorphTarget>& targets,
                              const std::vector<std::pair<std::string, float>>& weights) {
    for (const auto& [key, rawWeight] : weights) {
        const float w = std::clamp(rawWeight, -1.0f, 1.0f);
        if (w == 0.0f) continue;
        for (const auto& t : targets) {
            if (t.name != key) continue;
            for (const auto& d : t.deltas) {
                if (d.vertexIndex < mesh.vertices.size()) {
                    mesh.vertices[d.vertexIndex].position.x += d.positionOffset.x * w;
                    mesh.vertices[d.vertexIndex].position.y += d.positionOffset.y * w;
                    mesh.vertices[d.vertexIndex].position.z += d.positionOffset.z * w;
                }
            }
        }
    }
    mesh.computeNormals();
    mesh.computeBounds();
}

struct Bone {
    std::string name;
    int32_t parentIndex = -1;
    Vec3 restPosition;
    Vec3 localRotationDeg;
};

struct SkeletonRig {
    std::string id = "humanoid_rig_v1";
    std::vector<Bone> bones;

    int32_t findBone(const std::string& name) const {
        for (size_t i = 0; i < bones.size(); ++i) {
            if (bones[i].name == name) return static_cast<int32_t>(i);
        }
        return -1;
    }

    bool validateHierarchy() const {
        if (bones.empty()) return false;
        for (size_t i = 0; i < bones.size(); ++i) {
            int32_t p = bones[i].parentIndex;
            if (p >= static_cast<int32_t>(i)) return false; // no cycles / forward refs
            if (p < -1) return false;
        }
        return true;
    }
};

inline SkeletonRig buildHumanoidRig() {
    SkeletonRig rig;
    rig.bones = {
        {"root",       -1, {0.0f, 0.00f, 0.0f}, {}},
        {"hips",        0, {0.0f, 0.88f, 0.0f}, {}},
        {"spine",       1, {0.0f, 0.14f, 0.0f}, {}},
        {"chest",       2, {0.0f, 0.18f, 0.0f}, {}},
        {"neck",        3, {0.0f, 0.22f, 0.0f}, {}},
        {"head",        4, {0.0f, 0.10f, 0.0f}, {}},
        {"left_arm",    3, {-0.27f, 0.14f, 0.0f}, {}},
        {"right_arm",   3, { 0.27f, 0.14f, 0.0f}, {}},
        {"left_leg",    1, {-0.10f, -0.05f, 0.0f}, {}},
        {"right_leg",   1, { 0.10f, -0.05f, 0.0f}, {}},
    };
    return rig;
}

enum class FacialPreset : uint8_t {
    Neutral = 0,
    Smile,
    Angry,
    Blink,
    JawOpen
};

inline const char* facialPresetKey(FacialPreset preset) {
    switch (preset) {
        case FacialPreset::Smile:   return "face.smile";
        case FacialPreset::Angry:   return "face.angry";
        case FacialPreset::Blink:   return "face.blink";
        case FacialPreset::JawOpen: return "face.jaw_open";
        default:                    return "face.neutral";
    }
}

} // namespace rakan::character
