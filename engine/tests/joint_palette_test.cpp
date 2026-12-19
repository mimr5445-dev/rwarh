#include "../animation/joint_palette.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::JointPalette palette;
    assert(!palette.init(0));
    assert(!palette.init(rakan::JointPalette::kMaxJoints + 1));
    assert(palette.init(4));
    assert(palette.count() == 4);

    // Default identity matrix
    assert(palette.at(0).m[0] == 1.0f && palette.at(0).m[5] == 1.0f);

    rakan::Mat4f moved = rakan::Mat4f::identity();
    moved.m[12] = 2.5f;
    assert(palette.set_joint(1, moved));
    assert(!palette.set_joint(4, moved));
    assert(palette.at(1).m[12] == 2.5f);

    std::cout << "JOINT_PALETTE_TESTS_PASSED\n";
    return 0;
}
