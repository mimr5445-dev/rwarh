#include "../renderer/orbit_controller.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    rakan::OrbitController cam;

    // 1. Orbit drag updates yaw and clamps pitch
    cam.on_drag(40.0f, 1000.0f, 0.5f);
    assert(std::fabs(cam.yaw_deg() - 20.0f) < 1e-4f);
    assert(cam.pitch_deg() == rakan::OrbitController::kMaxPitchDeg);

    cam.on_drag(0.0f, -2000.0f, 0.5f);
    assert(cam.pitch_deg() == rakan::OrbitController::kMinPitchDeg);

    // 2. Zoom clamps distance
    cam.on_zoom(100.0f);
    assert(cam.distance() == rakan::OrbitController::kMinDistance);
    cam.on_zoom(-200.0f);
    assert(cam.distance() == rakan::OrbitController::kMaxDistance);

    // 3. Resize preserves camera angles
    const float saved_yaw = cam.yaw_deg();
    cam.on_resize(1080, 2400);
    assert(std::fabs(cam.aspect() - (1080.0f / 2400.0f)) < 1e-4f);
    assert(cam.yaw_deg() == saved_yaw);

    std::cout << "ORBIT_CONTROLLER_TESTS_PASSED\n";
    return 0;
}
