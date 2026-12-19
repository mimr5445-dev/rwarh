#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace rakan {

enum class VfxQualityTier : uint8_t {
    Eco = 0,
    Balanced = 1,
    High = 2,
    Ultra = 3,
};

/**
 * Coordinates touch camera zoom/orbit safety (multi-pointer & cancel)
 * and VFX particle budget caps per quality tier for the renderer (Native 16.2).
 */
class CameraVfxBridge {
public:
    static constexpr size_t max_particles_for_tier(VfxQualityTier tier) {
        switch (tier) {
            case VfxQualityTier::Eco: return 128u;
            case VfxQualityTier::Balanced: return 512u;
            case VfxQualityTier::High: return 1024u;
            case VfxQualityTier::Ultra: return 2048u;
        }
        return 128u;
    }

    void set_quality(VfxQualityTier tier) { tier_ = tier; }
    VfxQualityTier quality() const { return tier_; }
    size_t particle_cap() const { return max_particles_for_tier(tier_); }

    void on_pointer_down(int32_t pointer_id) {
        active_pointers_ = std::max(0, active_pointers_ + 1);
        last_pointer_id_ = pointer_id;
    }

    void on_pointer_up_or_cancel(int32_t /*pointer_id*/) {
        active_pointers_ = std::max(0, active_pointers_ - 1);
        if (active_pointers_ == 0) {
            last_pointer_id_ = -1;
            pinch_scale_ = 1.0f;
        }
    }

    bool apply_pinch(float scale_delta) {
        if (!std::isfinite(scale_delta) || scale_delta <= 0.0f || active_pointers_ < 2) {
            return false;
        }
        pinch_scale_ = std::clamp(pinch_scale_ * scale_delta, 0.25f, 4.0f);
        return true;
    }

    void reset_on_context_lost() {
        active_pointers_ = 0;
        last_pointer_id_ = -1;
        pinch_scale_ = 1.0f;
    }

    int32_t active_pointers() const { return active_pointers_; }
    float pinch_scale() const { return pinch_scale_; }

private:
    VfxQualityTier tier_ = VfxQualityTier::Balanced;
    int32_t active_pointers_ = 0;
    int32_t last_pointer_id_ = -1;
    float pinch_scale_ = 1.0f;
};

}  // namespace rakan
