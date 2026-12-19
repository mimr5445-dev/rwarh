#pragma once

#include "../physics/collision.h"
#include "../physics/physics_runtime_bridge.h"
#include "humanoid_skinning.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace rakan::character {

struct Capsule {
    Vec3 a;
    Vec3 b;
    float radius = 0.15f;
};

inline Vec3 closestPointOnSegment(const Vec3& p, const Vec3& a, const Vec3& b) {
    const Vec3 ab{b.x - a.x, b.y - a.y, b.z - a.z};
    const float abLen2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
    if (abLen2 <= 1e-8f) return a;
    const float t = std::clamp(
        ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / abLen2,
        0.0f, 1.0f);
    return {a.x + ab.x * t, a.y + ab.y * t, a.z + ab.z * t};
}

inline bool capsuleOverlapSphere(const Capsule& cap, const Vec3& center, float sphereRadius, Vec3* outPush = nullptr) {
    const Vec3 q = closestPointOnSegment(center, cap.a, cap.b);
    const float dx = center.x - q.x;
    const float dy = center.y - q.y;
    const float dz = center.z - q.z;
    const float dist2 = dx * dx + dy * dy + dz * dz;
    const float minDist = cap.radius + sphereRadius;
    if (dist2 >= minDist * minDist) return false;
    const float dist = std::sqrt(dist2);
    if (outPush) {
        if (dist > 1e-5f) {
            const float pen = minDist - dist;
            *outPush = {(dx / dist) * pen, (dy / dist) * pen, (dz / dist) * pen};
        } else {
            *outPush = {0.0f, minDist, 0.0f};
        }
    }
    return true;
}

inline float capsuleResolveGround(Capsule& cap, float floorY = 0.0f) {
    const float lowest = std::min(cap.a.y, cap.b.y) - cap.radius;
    if (lowest < floorY) {
        const float lift = floorY - lowest;
        cap.a.y += lift;
        cap.b.y += lift;
        return lift;
    }
    return 0.0f;
}

struct SecondaryNode {
    Vec3 pos;
    Vec3 prevPos;
    bool pinned = false;
    float radius = 0.025f;
};

/**
 * Bounded Verlet secondary motion chain for hair cards and cloth tails.
 * Enforces fixed segment length, damping, max step displacement, and capsule collision.
 */
class SecondaryMotionChain {
public:
    float gravityY = -9.81f;
    float damping = 0.90f;
    float maxStepSpeed = 6.0f;
    uint32_t constraintIterations = 3;
    float cullDistanceMeters = 15.0f;

    void initChain(const Vec3& anchor, uint32_t nodeCount, float segmentLength) {
        nodes_.clear();
        segmentLength_ = std::max(0.01f, segmentLength);
        const uint32_t n = std::clamp(nodeCount, 2u, 12u);
        for (uint32_t i = 0; i < n; ++i) {
            const Vec3 p{anchor.x, anchor.y - static_cast<float>(i) * segmentLength_, anchor.z};
            nodes_.push_back({p, p, i == 0, 0.025f});
        }
        active_ = true;
    }

    bool isActive() const { return active_; }
    size_t constraintCount() const {
        return nodes_.size() > 1 ? (nodes_.size() - 1) * activeIterations_ : 0u;
    }
    const std::vector<SecondaryNode>& nodes() const { return nodes_; }

    void step(float fixedDt,
              const Vec3& anchor,
              float distanceToCameraMeters,
              const Vec3& windAccel = {},
              const Capsule* collider = nullptr) {
        if (nodes_.empty() || !std::isfinite(fixedDt) || fixedDt <= 0.0f) return;

        // Distance-based LOD / culling to preserve mobile battery and CPU budget
        if (distanceToCameraMeters > cullDistanceMeters) {
            active_ = false;
            activeIterations_ = 0;
            for (size_t i = 0; i < nodes_.size(); ++i) {
                nodes_[i].pos = {anchor.x, anchor.y - static_cast<float>(i) * segmentLength_, anchor.z};
                nodes_[i].prevPos = nodes_[i].pos;
            }
            return;
        }
        active_ = true;
        activeIterations_ = (distanceToCameraMeters > cullDistanceMeters * 0.6f)
            ? 1u
            : std::max(1u, constraintIterations);

        nodes_[0].pos = anchor;
        nodes_[0].prevPos = anchor;

        const float maxDisp = maxStepSpeed * fixedDt;
        const float dt2 = fixedDt * fixedDt;
        for (size_t i = 1; i < nodes_.size(); ++i) {
            auto& node = nodes_[i];
            float vx = (node.pos.x - node.prevPos.x) * damping;
            float vy = (node.pos.y - node.prevPos.y) * damping;
            float vz = (node.pos.z - node.prevPos.z) * damping;
            vx = std::clamp(vx + windAccel.x * dt2, -maxDisp, maxDisp);
            vy = std::clamp(vy + (gravityY + windAccel.y) * dt2, -maxDisp, maxDisp);
            vz = std::clamp(vz + windAccel.z * dt2, -maxDisp, maxDisp);
            node.prevPos = node.pos;
            node.pos.x += vx;
            node.pos.y += vy;
            node.pos.z += vz;
            if (!std::isfinite(node.pos.x) || !std::isfinite(node.pos.y) || !std::isfinite(node.pos.z)) {
                node.pos = anchor;
                node.prevPos = anchor;
            }
        }

        // Fixed distance constraints + optional capsule collision push-out
        for (uint32_t it = 0; it < activeIterations_; ++it) {
            nodes_[0].pos = anchor;
            for (size_t i = 0; i + 1 < nodes_.size(); ++i) {
                auto& a = nodes_[i];
                auto& b = nodes_[i + 1];
                const float dx = b.pos.x - a.pos.x;
                const float dy = b.pos.y - a.pos.y;
                const float dz = b.pos.z - a.pos.z;
                const float dist = std::sqrt(dx * dx + dy * dy + dz * dz);
                if (dist > 1e-6f) {
                    const float diff = (dist - segmentLength_) / dist;
                    if (a.pinned) {
                        b.pos.x -= dx * diff;
                        b.pos.y -= dy * diff;
                        b.pos.z -= dz * diff;
                    } else {
                        a.pos.x += dx * diff * 0.5f;
                        a.pos.y += dy * diff * 0.5f;
                        a.pos.z += dz * diff * 0.5f;
                        b.pos.x -= dx * diff * 0.5f;
                        b.pos.y -= dy * diff * 0.5f;
                        b.pos.z -= dz * diff * 0.5f;
                    }
                }
                if (collider && !b.pinned) {
                    Vec3 push;
                    if (capsuleOverlapSphere(*collider, b.pos, b.radius, &push)) {
                        b.pos.x += push.x;
                        b.pos.y += push.y;
                        b.pos.z += push.z;
                    }
                }
                if (b.pos.y < 0.0f) b.pos.y = 0.0f;
            }
        }
    }

private:
    std::vector<SecondaryNode> nodes_;
    float segmentLength_ = 0.08f;
    bool active_ = true;
    uint32_t activeIterations_ = 3;
};

/**
 * CharacterPhysicsController integrates a character body with the existing
 * rakan::PhysicsRuntimeBridge (fixed 1/60s timestep, sleep/wake, floor plane,
 * explicit TransformOwner policy) plus bounded hair/cloth secondary motion.
 */
class CharacterPhysicsController {
public:
    explicit CharacterPhysicsController(uint32_t entityId = 1, float halfHeight = 0.85f)
        : entityId_(entityId), halfHeight_(halfHeight) {
        rakan::PhysicsEntityState state;
        state.entity_id = entityId_;
        state.x = 0.0f;
        state.y = halfHeight_;
        state.half_height = halfHeight_;
        state.owner = rakan::TransformOwner::Physics;
        bridge_.add_entity(state);

        bodyCapsule_ = {{0.0f, 0.25f, 0.0f}, {0.0f, 1.45f, 0.0f}, 0.22f};
        hairChain_.initChain({0.0f, 1.62f, -0.09f}, 4, 0.06f);
        capeChain_.initChain({0.0f, 1.38f, -0.13f}, 5, 0.12f);
    }

    void setTransformOwner(rakan::TransformOwner owner) { bridge_.set_owner(entityId_, owner); }
    void teleport(float x, float y) { bridge_.teleport(entityId_, x, y); }

    void step(float dtSec, float cameraDistanceMeters, const Vec3& windAccel = {}) {
        const size_t steps = bridge_.step(dtSec);
        const auto* st = bridge_.find(entityId_);
        if (!st) return;

        // Keep capsule grounded (never penetrates floor y=0)
        const float footY = st->y - halfHeight_;
        bodyCapsule_.a = {st->x, footY + 0.25f, 0.0f};
        bodyCapsule_.b = {st->x, footY + 1.45f, 0.0f};
        capsuleResolveGround(bodyCapsule_, 0.0f);

        const float clampedSteps = static_cast<float>(std::max<size_t>(1, steps));
        for (size_t i = 0; i < static_cast<size_t>(clampedSteps); ++i) {
            hairChain_.step(rakan::PhysicsRuntimeBridge::kFixedDt,
                            {st->x, footY + 1.62f, -0.09f},
                            cameraDistanceMeters, windAccel, &bodyCapsule_);
            capeChain_.step(rakan::PhysicsRuntimeBridge::kFixedDt,
                            {st->x, footY + 1.38f, -0.13f},
                            cameraDistanceMeters, windAccel, &bodyCapsule_);
        }
    }

    float rootY() const {
        const auto* st = bridge_.find(entityId_);
        return st ? (st->y - halfHeight_) : 0.0f;
    }

    float interpolationAlpha() const { return bridge_.interpolation_alpha(); }
    const Capsule& bodyCapsule() const { return bodyCapsule_; }
    const SecondaryMotionChain& hairChain() const { return hairChain_; }
    const SecondaryMotionChain& capeChain() const { return capeChain_; }
    size_t totalConstraintCount() const {
        return hairChain_.constraintCount() + capeChain_.constraintCount();
    }

private:
    uint32_t entityId_;
    float halfHeight_;
    rakan::PhysicsRuntimeBridge bridge_;
    Capsule bodyCapsule_;
    SecondaryMotionChain hairChain_;
    SecondaryMotionChain capeChain_;
};

} // namespace rakan::character
