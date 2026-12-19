#pragma once

#include <cmath>
#include <cstdint>
#include <vector>

namespace rakan {

enum class SkinError : uint8_t {
    Ok = 0,
    TooManyJoints = 1,
    JointIndexOutOfRange = 2,
    InvalidWeightSum = 3,
    NonFiniteWeight = 4,
};

struct VertexSkinInfluence {
    uint16_t joints[4] = {0, 0, 0, 0};
    float weights[4] = {1.0f, 0.0f, 0.0f, 0.0f};
};

/**
 * Validates and normalizes JOINTS_0 / WEIGHTS_0 skinning influences
 * against the hardware joint palette cap (kMaxJoints = 64 for ES 3.0 mobile safety).
 */
class SkinningValidator {
public:
    static constexpr size_t kMaxJoints = 64u;

    static SkinError validate_and_normalize(VertexSkinInfluence& inf, size_t joint_count) {
        if (joint_count == 0 || joint_count > kMaxJoints) {
            return SkinError::TooManyJoints;
        }
        float sum = 0.0f;
        for (int i = 0; i < 4; ++i) {
            if (!std::isfinite(inf.weights[i]) || inf.weights[i] < 0.0f) {
                return SkinError::NonFiniteWeight;
            }
            if (inf.weights[i] > 0.0f && inf.joints[i] >= joint_count) {
                return SkinError::JointIndexOutOfRange;
            }
            sum += inf.weights[i];
        }
        if (sum <= 1e-6f) {
            return SkinError::InvalidWeightSum;
        }
        const float inv = 1.0f / sum;
        for (int i = 0; i < 4; ++i) {
            inf.weights[i] *= inv;
        }
        return SkinError::Ok;
    }
};

}  // namespace rakan
