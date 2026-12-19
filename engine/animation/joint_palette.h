#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace rakan {

struct Mat4f {
    std::array<float, 16> m = {
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1,
    };

    static Mat4f identity() { return {}; }
};

/**
 * Fixed-limit joint matrix palette for GLES3 GPU skinning.
 * Safely clamps/rejects rigs exceeding kMaxJoints and preserves identity poses.
 */
class JointPalette {
public:
    static constexpr size_t kMaxJoints = 64;

    bool init(size_t joint_count) {
        if (joint_count == 0 || joint_count > kMaxJoints) return false;
        matrices_.assign(joint_count, Mat4f::identity());
        return true;
    }

    size_t count() const { return matrices_.size(); }

    bool set_joint(size_t index, const Mat4f& mat) {
        if (index >= matrices_.size()) return false;
        matrices_[index] = mat;
        return true;
    }

    const Mat4f* data() const { return matrices_.empty() ? nullptr : matrices_.data(); }

    const Mat4f& at(size_t index) const { return matrices_.at(index); }

private:
    std::vector<Mat4f> matrices_;
};

}  // namespace rakan
