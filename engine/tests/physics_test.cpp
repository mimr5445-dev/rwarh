#include "../physics/physics_world.h"

#include <cassert>
#include <iostream>

int main() {
    // 1. AABB overlap
    const rakan::AABB a{{0, 0, 0}, {2, 2, 2}};
    const rakan::AABB b{{1, 1, 1}, {3, 3, 3}};
    const rakan::AABB c{{5, 5, 5}, {6, 6, 6}};
    assert(a.overlaps(b));
    assert(!a.overlaps(c));

    // 2. Gravity & ground plane
    rakan::PhysicsWorld world;
    world.bodies.push_back({1, {0.0f, 5.0f, 0.0f}, {0.0f, 0.0f, 0.0f}, 1.0f, true, false});
    for (int i = 0; i < 120; ++i) {
        world.step(1.0f / 60.0f);
    }
    assert(world.bodies[0].position.y == 0.0f);
    assert(world.bodies[0].velocity.y == 0.0f);

    std::cout << "PHYSICS_TESTS_PASSED\n";
    return 0;
}
