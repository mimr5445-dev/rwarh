#pragma once

#include "../core/scene_manager.h"

#include <cstdint>
#include <vector>

namespace rakan {

struct AABB {
    Vec3 min{0.0f, 0.0f, 0.0f};
    Vec3 max{0.0f, 0.0f, 0.0f};

    bool overlaps(const AABB& other) const {
        return (min.x <= other.max.x && max.x >= other.min.x) &&
               (min.y <= other.max.y && max.y >= other.min.y) &&
               (min.z <= other.max.z && max.z >= other.min.z);
    }
};

struct RigidBody {
    EntityId entity_id = 0;
    Vec3 position{0.0f, 0.0f, 0.0f};
    Vec3 velocity{0.0f, 0.0f, 0.0f};
    float mass = 1.0f;
    bool use_gravity = true;
    bool is_static = false;
};

/**
 * Minimal fixed-step physics world with gravity and ground-plane clamping (y >= 0).
 */
class PhysicsWorld {
public:
    float gravity_y = -9.81f;
    std::vector<RigidBody> bodies;

    void step(float fixed_dt) {
        if (fixed_dt <= 0.0f) return;
        for (auto& body : bodies) {
            if (body.is_static || body.mass <= 0.0f) continue;
            if (body.use_gravity) {
                body.velocity.y += gravity_y * fixed_dt;
            }
            body.position.x += body.velocity.x * fixed_dt;
            body.position.y += body.velocity.y * fixed_dt;
            body.position.z += body.velocity.z * fixed_dt;
            if (body.position.y < 0.0f) {
                body.position.y = 0.0f;
                if (body.velocity.y < 0.0f) body.velocity.y = 0.0f;
            }
        }
    }
};

}  // namespace rakan
