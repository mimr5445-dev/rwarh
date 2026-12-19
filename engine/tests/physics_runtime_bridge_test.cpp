#include <cassert>
#include <cmath>
#include <cstdio>

#include "../physics/physics_runtime_bridge.h"

int main() {
    rakan::PhysicsRuntimeBridge bridge;
    bridge.add_entity({1u, 0.0f, 5.0f, 5.0f, 0.0f, 0.5f, false, false, rakan::TransformOwner::Physics});

    // 1. Fixed step drops body onto floor and sleeps
    for (int i = 0; i < 120; ++i) {
        bridge.step(rakan::PhysicsRuntimeBridge::kFixedDt);
    }
    const auto* e = bridge.find(1u);
    assert(e != nullptr);
    assert(std::fabs(e->y - 0.5f) < 1e-4f);
    assert(e->sleeping);

    // 2. Ownership change blocks physics update
    bridge.teleport(1u, 0.0f, 5.0f);
    bridge.set_owner(1u, rakan::TransformOwner::Animation);
    bridge.step(rakan::PhysicsRuntimeBridge::kFixedDt);
    assert(std::fabs(bridge.find(1u)->y - 5.0f) < 1e-4f);

    // 3. Pause prevents step accumulation
    bridge.set_owner(1u, rakan::TransformOwner::Physics);
    bridge.set_paused(true);
    assert(bridge.step(0.1f) == 0);
    bridge.set_paused(false);
    assert(bridge.step(0.5f) > 0); // clamped to 0.25s

    // 4. Remove entity
    assert(bridge.remove_entity(1u));
    assert(bridge.find(1u) == nullptr);

    std::printf("PHYSICS_RUNTIME_BRIDGE_TESTS_PASSED\n");
    return 0;
}
