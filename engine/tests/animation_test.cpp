#include "../animation/skeleton.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    // 1. Skeleton hierarchy
    rakan::Skeleton skel;
    const int32_t root = skel.add_bone("root", -1);
    const int32_t spine = skel.add_bone("spine", root);
    const int32_t head = skel.add_bone("head", spine);
    assert(skel.bone_count() == 3);
    assert(skel.bones[head].parent_index == spine);

    // 2. AnimationClip linear sampling
    rakan::AnimationClip clip;
    clip.name = "walk";
    clip.duration_sec = 2.0f;
    clip.keys = {
        {0.0f, {0.0f, 0.0f, 0.0f}},
        {2.0f, {4.0f, 0.0f, 0.0f}},
    };

    const auto start = clip.sample_position(-1.0f);
    const auto mid = clip.sample_position(1.0f);
    const auto end = clip.sample_position(5.0f);
    assert(std::fabs(start.x - 0.0f) < 1e-5f);
    assert(std::fabs(mid.x - 2.0f) < 1e-5f);
    assert(std::fabs(end.x - 4.0f) < 1e-5f);

    std::cout << "ANIMATION_TESTS_PASSED\n";
    return 0;
}
