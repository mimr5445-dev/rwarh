#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace rakan {

enum class TransformOwner : uint8_t {
    Physics = 0,
    Animation = 1,
    Manual = 2,
};

struct PhysicsEntityState {
    uint32_t entity_id = 0;
    float x = 0.0f;
    float y = 0.0f;
    float prev_y = 0.0f;
    float vy = 0.0f;
    float half_height = 0.5f;
    bool is_static = false;
    bool sleeping = false;
    TransformOwner owner = TransformOwner::Physics;
};

/**
 * Deterministic fixed-timestep physics runtime bridge (Native 16.1).
 * Connects entity transforms to fixed-step gravity & floor collision with
 * pause/resume, sleep/wake, teleport, remove, ownership policy, and speed clamp.
 */
class PhysicsRuntimeBridge {
public:
    static constexpr float kFixedDt = 1.0f / 60.0f;
    static constexpr float kGravity = -9.81f;
    static constexpr float kMaxSpeed = 100.0f;
    static constexpr float kFloorY = 0.0f;

    void add_entity(PhysicsEntityState e) {
        e.prev_y = e.y;
        entities_.push_back(e);
    }

    bool remove_entity(uint32_t entity_id) {
        auto it = std::find_if(entities_.begin(), entities_.end(),
                               [&](const PhysicsEntityState& e) { return e.entity_id == entity_id; });
        if (it == entities_.end()) return false;
        entities_.erase(it);
        return true;
    }

    void set_owner(uint32_t entity_id, TransformOwner owner) {
        for (auto& e : entities_) {
            if (e.entity_id == entity_id) {
                e.owner = owner;
                if (owner == TransformOwner::Physics) e.sleeping = false;
                return;
            }
        }
    }

    void teleport(uint32_t entity_id, float x, float y) {
        if (!std::isfinite(x) || !std::isfinite(y)) return;
        for (auto& e : entities_) {
            if (e.entity_id == entity_id) {
                e.x = x;
                e.y = y;
                e.prev_y = y;
                e.vy = 0.0f;
                e.sleeping = false;
                return;
            }
        }
    }

    void set_paused(bool paused) { paused_ = paused; }

    size_t step(float dt_sec) {
        if (paused_ || !std::isfinite(dt_sec) || dt_sec <= 0.0f) return 0;
        const float clamped = std::min(dt_sec, 0.25f);
        accumulator_ += clamped;
        size_t steps = 0;
        while (accumulator_ >= kFixedDt) {
            accumulator_ -= kFixedDt;
            fixed_tick();
            ++steps;
        }
        return steps;
    }

    float interpolation_alpha() const {
        return std::clamp(accumulator_ / kFixedDt, 0.0f, 1.0f);
    }

    const PhysicsEntityState* find(uint32_t entity_id) const {
        for (const auto& e : entities_) {
            if (e.entity_id == entity_id) return &e;
        }
        return nullptr;
    }

private:
    void fixed_tick() {
        for (auto& e : entities_) {
            e.prev_y = e.y;
            if (e.is_static || e.sleeping || e.owner != TransformOwner::Physics) continue;
            e.vy = std::clamp(e.vy + kGravity * kFixedDt, -kMaxSpeed, kMaxSpeed);
            e.y += e.vy * kFixedDt;
            const float min_y = kFloorY + e.half_height;
            if (e.y <= min_y) {
                e.y = min_y;
                e.vy = 0.0f;
                e.sleeping = true;
            }
        }
    }

    std::vector<PhysicsEntityState> entities_;
    float accumulator_ = 0.0f;
    bool paused_ = false;
};

}  // namespace rakan
