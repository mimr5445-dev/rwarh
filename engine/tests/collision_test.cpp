#include "../physics/collision.h"

#include <cassert>
#include <cmath>
#include <iostream>
#include <vector>

int main() {
    // 1. Overlapping dynamic body vs static floor
    std::vector<rakan::RigidBody> bodies = {
        {1, {0.0f, -0.5f, 0.0f}, {5.0f, 0.5f, 5.0f}, 0.0f},  // static floor top at y=0
        {2, {0.0f, 0.3f, 0.0f}, {0.5f, 0.5f, 0.5f}, 1.0f},   // overlaps floor by 0.2
        {3, {10.0f, 5.0f, 0.0f}, {0.5f, 0.5f, 0.5f}, 1.0f},  // non-overlapping
    };
    const auto contacts = rakan::CollisionSolver::detect(bodies);
    assert(contacts.size() == 1);
    assert(std::fabs(contacts[0].penetration_y - 0.2f) < 1e-4f);

    const size_t resolved = rakan::CollisionSolver::resolve(bodies);
    assert(resolved == 1);
    assert(std::fabs(bodies[0].position.y - (-0.5f)) < 1e-4f);  // static unmoved
    assert(std::fabs(bodies[1].position.y - 0.5f) < 1e-4f);     // dynamic pushed to y=0.5

    // 2. Post-resolution check has zero remaining penetration
    const auto after = rakan::CollisionSolver::detect(bodies);
    for (const auto& c : after) {
        assert(c.penetration_y < 1e-4f);
    }

    std::cout << "COLLISION_TESTS_PASSED\n";
    return 0;
}
