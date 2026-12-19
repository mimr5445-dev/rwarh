#include "../vfx/vfx_emitter.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::VfxEmitter fx;
    fx.type = rakan::VfxType::Explosion;
    fx.requested_particles = 500;
    fx.duration_sec = 1.0f;

    assert(fx.active_particle_budget(rakan::QualityTier::Eco) == 64);
    assert(fx.active_particle_budget(rakan::QualityTier::Balanced) == 256);
    assert(fx.active_particle_budget(rakan::QualityTier::High) == 500);
    assert(fx.active_particle_budget(rakan::QualityTier::Ultra) == 500);

    assert(fx.active);
    fx.update(0.6f);
    assert(fx.active);
    fx.update(0.6f);
    assert(!fx.active);

    std::cout << "VFX_TESTS_PASSED\n";
    return 0;
}
