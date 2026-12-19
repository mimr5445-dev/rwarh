#include "../character/character_animation.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    using namespace rakan;
    using namespace rakan::character;

    // 1. Deterministic seek, loop & speed on AnimationMixer (reusing AnimationPlayer)
    CharacterAnimationMixer mixer;
    mixer.setLocomotionBlend(0.5f); // walk
    mixer.setSpeed(1.5f);
    mixer.setLoop(true);
    mixer.seek(0.25f);
    auto f1 = mixer.step(0.0f);
    mixer.seek(0.25f);
    auto f2 = mixer.step(0.0f);
    assert(std::fabs(f1.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x -
                     f2.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x) < 1e-5f);

    // 2. Smooth idle -> walk -> run transitions with no pose jump
    mixer.seek(0.0f);
    float prevLeg = 0.0f;
    for (int i = 0; i <= 20; ++i) {
        mixer.setLocomotionBlend(static_cast<float>(i) / 20.0f);
        auto f = mixer.step(0.016f);
        float leg = f.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x;
        if (i > 0) {
            assert(std::fabs(leg - prevLeg) < 15.0f); // continuous cross-fade
        }
        prevLeg = leg;
    }

    // 3. Upper-body wave mask preserves lower-body walk rotations
    mixer.setLocomotionBlend(0.5f);
    mixer.setActionWeight(0.0f);
    mixer.seek(0.1f);
    auto walkOnly = mixer.step(0.0f);
    mixer.setActionWeight(1.0f);
    mixer.seek(0.1f);
    auto walkWave = mixer.step(0.0f);
    assert(std::fabs(walkOnly.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x -
                     walkWave.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x) < 1e-5f);
    assert(walkWave.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)].x < -100.0f);

    // 4. TransformOwner root motion policy
    mixer.setRootMotionOwner(TransformOwner::Animation);
    auto animRoot = mixer.step(0.1f);
    assert(animRoot.rootMotionDelta.z > 0.1f);
    mixer.setRootMotionOwner(TransformOwner::Physics);
    auto physRoot = mixer.step(0.1f);
    assert(physRoot.rootMotionDelta.z == 0.0f && physRoot.desiredForwardSpeed > 0.5f);

    // 5. Analytical 2-bone IK solver reaches reachable target & clamps unreachable target
    TwoBoneIkResult reachable = solveTwoBoneIk({0.0f, 1.0f, 0.0f}, {0.0f, 0.35f, 0.25f}, {0.0f, 0.0f, 1.0f}, 0.43f, 0.42f);
    assert(!reachable.clampedToReach);
    assert(reachable.targetError < 1e-3f);

    TwoBoneIkResult far = solveTwoBoneIk({0.0f, 1.0f, 0.0f}, {0.0f, -5.0f, 0.0f}, {0.0f, 0.0f, 1.0f}, 0.43f, 0.42f);
    assert(far.clampedToReach);
    assert(std::isfinite(far.endPos.y) && far.endPos.y >= 0.14f);

    // 6. Retarget clip across two different body proportions
    SkeletonProfile shortP{0.82f, 0.90f, 0.95f, 0.85f, 1.0f};
    SkeletonProfile tallP{1.22f, 1.15f, 1.05f, 1.18f, 0.95f};
    HumanoidPose retargeted = retargetPose(walkOnly.pose, shortP, tallP);
    assert(retargeted.rootOffset.y > walkOnly.pose.rootOffset.y);
    assert(std::fabs(retargeted.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x -
                     walkOnly.pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x) < 1e-5f);

    std::cout << "CHARACTER_ANIMATION_TESTS_PASSED\n";
    return 0;
}
