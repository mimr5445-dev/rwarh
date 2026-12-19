#pragma once

#include "../core/scene_manager.h"

#include <cstdint>
#include <string>
#include <vector>

namespace rakan {

struct Bone {
    int32_t parent_index = -1;  // -1 = root bone
    std::string name;
    Transform bind_pose;
};

struct Skeleton {
    std::vector<Bone> bones;

    int32_t add_bone(const std::string& name, int32_t parent_index = -1) {
        const int32_t idx = static_cast<int32_t>(bones.size());
        bones.push_back({parent_index, name, {}});
        return idx;
    }

    std::size_t bone_count() const { return bones.size(); }
};

struct Keyframe {
    float time_sec = 0.0f;
    Vec3 position{0.0f, 0.0f, 0.0f};
};

struct AnimationClip {
    std::string name;
    float duration_sec = 0.0f;
    std::vector<Keyframe> keys;

    Vec3 sample_position(float t) const {
        if (keys.empty()) return {};
        if (t <= keys.front().time_sec) return keys.front().position;
        if (t >= keys.back().time_sec) return keys.back().position;
        for (std::size_t i = 0; i + 1 < keys.size(); ++i) {
            const auto& a = keys[i];
            const auto& b = keys[i + 1];
            if (t >= a.time_sec && t <= b.time_sec) {
                const float span = b.time_sec - a.time_sec;
                const float u = span > 0.0f ? (t - a.time_sec) / span : 0.0f;
                return {
                    a.position.x + (b.position.x - a.position.x) * u,
                    a.position.y + (b.position.y - a.position.y) * u,
                    a.position.z + (b.position.z - a.position.z) * u,
                };
            }
        }
        return keys.back().position;
    }
};

}  // namespace rakan
