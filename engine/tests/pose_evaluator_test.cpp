#include <cassert>
#include <cmath>
#include <cstdio>

#include "../animation/pose_evaluator.h"

static bool approx(float a, float b, float eps = 1e-4f) {
    return std::fabs(a - b) <= eps;
}

int main() {
    rakan::AnimationPlayer player;
    player.set_duration(2.0f);
    player.set_loop(true);
    player.set_speed(2.0f);
    player.play();

    // Advance wraps around duration
    player.advance(0.75f); // +1.5s
    assert(approx(player.time(), 1.5f));
    player.advance(0.5f);  // +1.0s -> 2.5 -> 0.5
    assert(approx(player.time(), 0.5f));

    // Direct seek matches deterministic pose evaluation
    rakan::JointPoseTrack root;
    root.parent_index = -1;
    root.keys = {{0.0f, {0.0f, 0.0f, 0.0f}}, {2.0f, {2.0f, 0.0f, 0.0f}}};

    rakan::JointPoseTrack child;
    child.parent_index = 0;
    child.keys = {{0.0f, {0.0f, 1.0f, 0.0f}}, {2.0f, {0.0f, 3.0f, 0.0f}}};

    std::vector<rakan::Vec3Pose> global;
    assert(rakan::AnimationPlayer::evaluate_global_translations({root, child}, 1.0f, global));
    assert(approx(global[0].x, 1.0f));
    assert(approx(global[1].x, 1.0f));
    assert(approx(global[1].y, 2.0f));

    // Invalid parent order rejected
    rakan::JointPoseTrack bad_root;
    bad_root.parent_index = 1;
    assert(!rakan::AnimationPlayer::evaluate_global_translations({bad_root, child}, 0.0f, global));

    // Blend two poses
    const auto mixed = rakan::AnimationPlayer::blend({0.0f, 0.0f, 0.0f}, {10.0f, 20.0f, 30.0f}, 0.25f);
    assert(approx(mixed.x, 2.5f) && approx(mixed.y, 5.0f) && approx(mixed.z, 7.5f));

    std::printf("POSE_EVALUATOR_TESTS_PASSED\n");
    return 0;
}
