#include "../renderer/camera.h"
#include "../renderer/quality_tier.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    // 1. Perspective matrix sanity
    const auto p = rakan::Mat4::perspective(1.0f, 16.0f / 9.0f, 0.1f, 100.0f);
    assert(p.m[0] > 0.0f && p.m[5] > 0.0f);
    assert(p.m[11] == -1.0f);

    // 2. OrbitCamera clamps
    rakan::OrbitCamera cam;
    cam.orbit(0.5f, 10.0f);
    assert(cam.pitch() <= 1.4f);
    cam.zoom(-100.0f);
    assert(cam.distance() >= 0.5f);
    cam.zoom(1000.0f);
    assert(cam.distance() <= 200.0f);
    cam.pan(2.0f, -1.0f);
    assert(std::fabs(cam.target().x - 2.0f) < 1e-5f);

    // 3. Quality tiers
    const auto eco = rakan::get_quality_settings(rakan::QualityTier::Eco);
    const auto ultra = rakan::get_quality_settings(rakan::QualityTier::Ultra);
    assert(!eco.shadows_enabled);
    assert(ultra.shadows_enabled && ultra.shadow_map_size == 4096);
    assert(ultra.target_fps == 60);

    std::cout << "RENDERER_TESTS_PASSED\n";
    return 0;
}
