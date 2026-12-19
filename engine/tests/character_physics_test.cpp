#include "../character/character_physics.h"

#include <cassert>
#include <chrono>
#include <cmath>
#include <iostream>

int main() {
    using namespace rakan;
    using namespace rakan::character;

    // 1. Capsule ground & sphere overlap resolution
    Capsule cap{{0.0f, -0.3f, 0.0f}, {0.0f, 1.0f, 0.0f}, 0.2f};
    const float lift = capsuleResolveGround(cap, 0.0f);
    assert(lift > 0.49f);
    assert(std::fabs(cap.a.y - cap.radius) < 1e-4f);

    Vec3 push;
    assert(capsuleOverlapSphere(cap, {0.15f, 0.6f, 0.0f}, 0.10f, &push));
    assert(push.x > 0.0f);

    // 2. CharacterPhysicsController grounded & stable over 1,200 fixed steps (20s simulated)
    CharacterPhysicsController ctrl(42, 0.85f);
    ctrl.teleport(0.0f, 2.5f); // Drop character from 2.5m

    auto t0 = std::chrono::steady_clock::now();
    for (int i = 0; i < 1200; ++i) {
        const Vec3 wind{(i % 60 < 30) ? 2.5f : -2.5f, 0.0f, 1.0f};
        ctrl.step(1.0f / 60.0f, 3.5f, wind);
        assert(ctrl.rootY() >= -1e-4f); // Never penetrates ground plane
        for (const auto& n : ctrl.hairChain().nodes()) {
            assert(std::isfinite(n.pos.x) && std::isfinite(n.pos.y) && std::isfinite(n.pos.z));
            assert(n.pos.y >= -1e-4f);
            assert(std::fabs(n.pos.x) < 5.0f && std::fabs(n.pos.z) < 5.0f);
        }
        for (const auto& n : ctrl.capeChain().nodes()) {
            assert(std::isfinite(n.pos.x) && std::isfinite(n.pos.y) && std::isfinite(n.pos.z));
            assert(n.pos.y >= -1e-4f);
        }
    }
    auto t1 = std::chrono::steady_clock::now();
    const auto us = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();
    assert(std::fabs(ctrl.rootY()) < 1e-3f); // Settled cleanly onto ground
    assert(ctrl.totalConstraintCount() > 0);

    // 3. Distance-based culling pauses secondary motion beyond cullDistance
    ctrl.step(1.0f / 60.0f, 25.0f, {5.0f, 0.0f, 0.0f});
    assert(!ctrl.hairChain().isActive());
    assert(!ctrl.capeChain().isActive());
    assert(ctrl.totalConstraintCount() == 0);

    // 4. TransformOwner policy respected (Animation owns -> physics leaves root elevated)
    ctrl.setTransformOwner(TransformOwner::Animation);
    ctrl.teleport(0.0f, 2.0f);
    for (int i = 0; i < 30; ++i) ctrl.step(1.0f / 60.0f, 3.0f);
    assert(ctrl.rootY() > 1.0f);

    std::cout << "CHARACTER_PHYSICS_TESTS_PASSED (1200 steps: " << us << " us host CPU)\n";
    return 0;
}
