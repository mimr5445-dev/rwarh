#include <cassert>
#include <cmath>
#include <cstdio>

#include "../renderer/camera_vfx_bridge.h"

int main() {
    rakan::CameraVfxBridge bridge;

    // 1. Quality tier particle caps
    assert(bridge.particle_cap() == 512u);
    bridge.set_quality(rakan::VfxQualityTier::Eco);
    assert(bridge.particle_cap() == 128u);
    bridge.set_quality(rakan::VfxQualityTier::Ultra);
    assert(bridge.particle_cap() == 2048u);

    // 2. Pinch ignored with single pointer or NaN
    bridge.on_pointer_down(0);
    assert(!bridge.apply_pinch(1.5f));
    bridge.on_pointer_down(1);
    assert(!bridge.apply_pinch(std::numeric_limits<float>::quiet_NaN()));
    assert(bridge.apply_pinch(2.0f));
    assert(std::fabs(bridge.pinch_scale() - 2.0f) < 1e-4f);

    // 3. Cancel & context lost reset state safely without jumps
    bridge.reset_on_context_lost();
    assert(bridge.active_pointers() == 0);
    assert(std::fabs(bridge.pinch_scale() - 1.0f) < 1e-4f);

    std::printf("CAMERA_VFX_BRIDGE_TESTS_PASSED\n");
    return 0;
}
