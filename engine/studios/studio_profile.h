#pragma once

#include "../renderer/quality_tier.h"

#include <array>
#include <cstdint>
#include <string_view>

namespace rakan {

enum class StudioId : uint8_t {
    Battle = 0,
    Action = 1,
    Story = 2,
    Strategy = 3,
    Explainer = 4,
    History = 5,
    Free = 6,
};

struct StudioProfile {
    StudioId id;
    std::string_view key;
    QualityTier default_quality;
    bool enable_physics;
    bool enable_vfx;
    float default_camera_distance;
};

inline constexpr std::array<StudioProfile, 7> kCoreStudios = {{
    {StudioId::Battle, "battle", QualityTier::Balanced, true, true, 12.0f},
    {StudioId::Action, "action", QualityTier::High, true, true, 6.0f},
    {StudioId::Story, "story", QualityTier::High, false, false, 4.5f},
    {StudioId::Strategy, "strategy", QualityTier::Balanced, false, true, 18.0f},
    {StudioId::Explainer, "explainer", QualityTier::Eco, false, false, 7.0f},
    {StudioId::History, "history", QualityTier::High, true, true, 10.0f},
    {StudioId::Free, "free", QualityTier::Balanced, true, true, 6.0f},
}};

inline const StudioProfile* find_studio_profile(std::string_view key) {
    for (const auto& s : kCoreStudios) {
        if (s.key == key) return &s;
    }
    return nullptr;
}

}  // namespace rakan
