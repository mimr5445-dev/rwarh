#pragma once

#include <cstdint>

namespace rakan {

enum class QualityTier : uint8_t {
    Eco = 0,
    Balanced = 1,
    High = 2,
    Ultra = 3,
};

struct QualitySettings {
    float render_scale;
    int32_t shadow_map_size;
    int32_t target_fps;
    bool shadows_enabled;
};

inline QualitySettings get_quality_settings(QualityTier tier) {
    switch (tier) {
        case QualityTier::Eco:
            return {0.65f, 0, 30, false};
        case QualityTier::Balanced:
            return {0.85f, 1024, 30, true};
        case QualityTier::High:
            return {1.0f, 2048, 60, true};
        case QualityTier::Ultra:
            return {1.0f, 4096, 60, true};
    }
    return {0.85f, 1024, 30, true};
}

}  // namespace rakan
