#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace rakan {

struct Vec3f {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

struct Aabb {
    Vec3f min;
    Vec3f max;

    bool overlaps(const Aabb& o) const {
        return (min.x <= o.max.x && max.x >= o.min.x) &&
               (min.y <= o.max.y && max.y >= o.min.y) &&
               (min.z <= o.max.z && max.z >= o.min.z);
    }
};

struct RigidBody {
    uint32_t id = 0;
    Vec3f position;
    Vec3f half_extents{0.5f, 0.5f, 0.5f};
    float inv_mass = 1.0f;  // 0 = static body

    Aabb bounds() const {
        return {
            {position.x - half_extents.x, position.y - half_extents.y, position.z - half_extents.z},
            {position.x + half_extents.x, position.y + half_extents.y, position.z + half_extents.z},
        };
    }
};

struct ContactPair {
    size_t a = 0;
    size_t b = 0;
    float penetration_y = 0.0f;
};

/**
 * Deterministic AABB broadphase + narrowphase contact generation and
 * minimal Y-axis separation for static/dynamic bodies.
 */
class CollisionSolver {
public:
    static std::vector<ContactPair> detect(const std::vector<RigidBody>& bodies) {
        std::vector<ContactPair> contacts;
        for (size_t i = 0; i < bodies.size(); ++i) {
            const Aabb ai = bodies[i].bounds();
            for (size_t j = i + 1; j < bodies.size(); ++j) {
                if (bodies[i].inv_mass == 0.0f && bodies[j].inv_mass == 0.0f) continue;
                const Aabb aj = bodies[j].bounds();
                if (!ai.overlaps(aj)) continue;
                const float pen_y = std::min(ai.max.y, aj.max.y) - std::max(ai.min.y, aj.min.y);
                contacts.push_back({i, j, pen_y});
            }
        }
        return contacts;
    }

    static size_t resolve(std::vector<RigidBody>& bodies) {
        const auto contacts = detect(bodies);
        for (const auto& c : contacts) {
            auto& a = bodies[c.a];
            auto& b = bodies[c.b];
            const float inv_sum = a.inv_mass + b.inv_mass;
            if (inv_sum <= 0.0f || c.penetration_y <= 0.0f) continue;
            const float dir = (a.position.y <= b.position.y) ? -1.0f : 1.0f;
            const float corr = c.penetration_y / inv_sum;
            a.position.y += dir * corr * a.inv_mass;
            b.position.y -= dir * corr * b.inv_mass;
        }
        return contacts.size();
    }
};

}  // namespace rakan
