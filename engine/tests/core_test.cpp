#include "../core/scene_clock.h"
#include "../core/scene_manager.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    // 1. SceneClock fixed-timestep behavior
    rakan::SceneClock clock(1.0 / 60.0, 0.25);
    assert(!clock.is_paused());
    assert(clock.advance(0.05) == 3);
    assert(std::fabs(clock.sim_time() - 0.05) < 1e-6);

    // Pause stops advancing
    clock.set_paused(true);
    assert(clock.advance(0.1) == 0);
    clock.set_paused(false);

    // Clamp prevents spiral-of-death on huge frame hitch
    const int32_t clamped_steps = clock.advance(10.0);
    assert(clamped_steps == 15);  // 0.25 / (1/60) = 15

    // 2. SceneManager entity lifecycle
    rakan::SceneManager scene;
    const auto hero = scene.create_entity("hero");
    const auto cam = scene.create_entity("camera");
    assert(hero != cam);
    assert(scene.count() == 2);

    auto* hero_ptr = scene.find_entity(hero);
    assert(hero_ptr != nullptr);
    hero_ptr->transform.position = {1.0f, 2.0f, 3.0f};
    assert(scene.find_entity(hero)->transform.position.y == 2.0f);

    assert(scene.destroy_entity(cam));
    assert(scene.find_entity(cam) == nullptr);
    assert(!scene.destroy_entity(cam));
    assert(scene.count() == 1);

    scene.clear();
    assert(scene.count() == 0);

    std::cout << "CORE_TESTS_PASSED\n";
    return 0;
}
