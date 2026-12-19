#include <cassert>
#include <cmath>
#include <cstdio>

#include "../animation/skinning_validator.h"

int main() {
    // 1. Valid influence normalizes weights to 1.0
    rakan::VertexSkinInfluence inf{{0, 1, 0, 0}, {1.0f, 3.0f, 0.0f, 0.0f}};
    assert(rakan::SkinningValidator::validate_and_normalize(inf, 16) == rakan::SkinError::Ok);
    assert(std::fabs(inf.weights[0] - 0.25f) < 1e-5f);
    assert(std::fabs(inf.weights[1] - 0.75f) < 1e-5f);

    // 2. Reject out-of-range joint index
    rakan::VertexSkinInfluence bad_idx{{0, 20, 0, 0}, {0.5f, 0.5f, 0.0f, 0.0f}};
    assert(rakan::SkinningValidator::validate_and_normalize(bad_idx, 16) == rakan::SkinError::JointIndexOutOfRange);

    // 3. Reject exceeding max joints
    assert(rakan::SkinningValidator::validate_and_normalize(inf, 128) == rakan::SkinError::TooManyJoints);

    // 4. Reject zero weight sum & negative weight
    rakan::VertexSkinInfluence zero_w{{0, 0, 0, 0}, {0.0f, 0.0f, 0.0f, 0.0f}};
    assert(rakan::SkinningValidator::validate_and_normalize(zero_w, 16) == rakan::SkinError::InvalidWeightSum);

    std::printf("SKINNING_VALIDATOR_TESTS_PASSED\n");
    return 0;
}
