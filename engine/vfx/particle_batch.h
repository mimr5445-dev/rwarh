#pragma once

#include <algorithm>
#include <cstdint>
#include <vector>

namespace rakan {

struct Particle {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
    float vx = 0.0f;
    float vy = 0.0f;
    float vz = 0.0f;
    float age = 0.0f;
    float lifetime = 1.0f;
    bool alive = false;
};

/**
 * Fixed-capacity deterministic particle batch for Dust/Sparks VFX.
 * Avoids unbounded allocations and respects quality-tier particle budgets.
 */
class ParticleBatch {
public:
    explicit ParticleBatch(size_t max_budget, uint32_t seed = 1337u)
        : pool_(max_budget), rng_state_(seed) {}

    size_t capacity() const { return pool_.size(); }

    size_t alive_count() const {
        size_t n = 0;
        for (const auto& p : pool_) {
            if (p.alive) ++n;
        }
        return n;
    }

    bool spawn(float x, float y, float z, float lifetime = 1.0f) {
        if (lifetime <= 0.0f) return false;
        for (auto& p : pool_) {
            if (!p.alive) {
                p.x = x;
                p.y = y;
                p.z = z;
                p.vx = next_signed() * 0.5f;
                p.vy = 0.5f + std::abs(next_signed()) * 1.5f;
                p.vz = next_signed() * 0.5f;
                p.age = 0.0f;
                p.lifetime = lifetime;
                p.alive = true;
                return true;
            }
        }
        return false;  // Budget exhausted
    }

    void step(float dt) {
        if (dt <= 0.0f) return;
        for (auto& p : pool_) {
            if (!p.alive) continue;
            p.age += dt;
            if (p.age >= p.lifetime) {
                p.alive = false;
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
        }
    }

    void trim(size_t new_budget) {
        if (new_budget < pool_.size()) {
            pool_.resize(new_budget);
        }
    }

private:
    float next_signed() {
        rng_state_ = rng_state_ * 1664525u + 1013904223u;
        const float u = static_cast<float>(rng_state_ & 0xFFFFu) / 65535.0f;
        return u * 2.0f - 1.0f;
    }

    std::vector<Particle> pool_;
    uint32_t rng_state_;
};

}  // namespace rakan
