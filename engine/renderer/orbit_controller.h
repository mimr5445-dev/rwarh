#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace rakan {

/**
 * Deterministic touch-driven orbit camera controller.
 * Clamps pitch and zoom distance, and handles surface/orientation resize safely.
 */
class OrbitController {
public:
    static constexpr float kMinPitchDeg = -85.0f;
    static constexpr float kMaxPitchDeg = 85.0f;
    static constexpr float kMinDistance = 1.0f;
    static constexpr float kMaxDistance = 50.0f;

    void on_drag(float dx_px, float dy_px, float sensitivity = 0.25f) {
        if (!std::isfinite(dx_px) || !std::isfinite(dy_px)) return;
        yaw_deg_ += dx_px * sensitivity;
        pitch_deg_ = std::clamp(pitch_deg_ + dy_px * sensitivity, kMinPitchDeg, kMaxPitchDeg);
    }

    void on_zoom(float scale_delta) {
        if (!std::isfinite(scale_delta)) return;
        distance_ = std::clamp(distance_ - scale_delta, kMinDistance, kMaxDistance);
    }

    void on_resize(int width, int height) {
        if (width > 0 && height > 0) {
            aspect_ = static_cast<float>(width) / static_cast<float>(height);
        }
    }

    float yaw_deg() const { return yaw_deg_; }
    float pitch_deg() const { return pitch_deg_; }
    float distance() const { return distance_; }
    float aspect() const { return aspect_; }

private:
    float yaw_deg_ = 0.0f;
    float pitch_deg_ = 15.0f;
    float distance_ = 6.0f;
    float aspect_ = 16.0f / 9.0f;
};

}  // namespace rakan
