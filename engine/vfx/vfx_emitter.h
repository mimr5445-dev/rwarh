#pragma once

#include "../core/scene_manager.h"
#include "../renderer/quality_tier.h"

#include <algorithm>
#include <cstdint>

namespace rakan {

enum class VfxType : uint8_t {
    Smoke = 0,
    Fire = 1,
    Dust = 2,
    Rain = 3,
    Sparks = 4,
    Explosion = 5,
};

inline uint32_t max_particles_for_tier(QualityTier tier) {
    switch (tier) {
        case QualityTier::Eco:
            return 64;
        case QualityTier::Balanced:
            return 256;
        case QualityTier::High:
            return 1024;
        case QualityTier::Ultra:
            return 4096;
    }
    return 256;
}

struct VfxEmitter {
    VfxType type = VfxType::Smoke;
    Vec3 position{0.0f, 0.0f, 0.0f};
    uint32_t requested_particles = 100;
    float duration_sec = 2.0f;
    float elapsed_sec = 0.0f;
    bool active = true;

    uint32_t active_particle_budget(QualityTier tier) const {
        return std::min(requested_particles, max_particles_for_tier(tier));
    }

    void update(float dt) {
        if (!active || dt <= 0.0f) return;
        elapsed_sec += dt;
        if (elapsed_sec >= duration_sec) {
            elapsed_sec = duration_sec;
            active = false;
        }
    }
};

}  // namespace rakan
