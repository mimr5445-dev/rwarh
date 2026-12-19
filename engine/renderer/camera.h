#pragma once

#include "../core/scene_manager.h"

#include <algorithm>
#include <array>
#include <cmath>

namespace rakan {

struct Mat4 {
    std::array<float, 16> m{};  // Column-major for OpenGL ES 3.0

    static Mat4 identity() {
        Mat4 out;
        out.m[0] = out.m[5] = out.m[10] = out.m[15] = 1.0f;
        return out;
    }

    static Mat4 perspective(float fov_y_rad, float aspect, float near_z, float far_z) {
        Mat4 out;
        const float f = 1.0f / std::tan(fov_y_rad * 0.5f);
        out.m[0] = f / std::max(aspect, 0.0001f);
        out.m[5] = f;
        out.m[10] = (far_z + near_z) / (near_z - far_z);
        out.m[11] = -1.0f;
        out.m[14] = (2.0f * far_z * near_z) / (near_z - far_z);
        return out;
    }
};

class OrbitCamera {
public:
    void orbit(float delta_yaw_rad, float delta_pitch_rad) {
        yaw_ += delta_yaw_rad;
        pitch_ = std::clamp(pitch_ + delta_pitch_rad, -1.4f, 1.4f);
    }

    void zoom(float delta_distance) {
        distance_ = std::clamp(distance_ + delta_distance, 0.5f, 200.0f);
    }

    void pan(float dx, float dy) {
        target_.x += dx;
        target_.y += dy;
    }

    Vec3 eye_position() const {
        const float cp = std::cos(pitch_);
        return {
            target_.x + distance_ * cp * std::sin(yaw_),
            target_.y + distance_ * std::sin(pitch_),
            target_.z + distance_ * cp * std::cos(yaw_),
        };
    }

    float yaw() const { return yaw_; }
    float pitch() const { return pitch_; }
    float distance() const { return distance_; }
    const Vec3& target() const { return target_; }

private:
    Vec3 target_{0.0f, 1.0f, 0.0f};
    float yaw_ = 0.0f;
    float pitch_ = 0.25f;
    float distance_ = 6.0f;
};

}  // namespace rakan
