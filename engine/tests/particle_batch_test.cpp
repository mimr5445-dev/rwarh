#include "../vfx/particle_batch.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::ParticleBatch batch(4, 42u);
    assert(batch.capacity() == 4);
    assert(batch.alive_count() == 0);

    // 1. Respect fixed budget
    for (int i = 0; i < 4; ++i) assert(batch.spawn(0.0f, 1.0f, 0.0f, 0.5f));
    assert(!batch.spawn(0.0f, 1.0f, 0.0f, 0.5f));
    assert(batch.alive_count() == 4);

    // 2. Particles expire cleanly and free slots
    batch.step(0.6f);
    assert(batch.alive_count() == 0);
    assert(batch.spawn(0.0f, 0.0f, 0.0f, 1.0f));
    assert(batch.alive_count() == 1);

    // 3. trim() reduces capacity on memory pressure
    batch.trim(2);
    assert(batch.capacity() == 2);

    std::cout << "PARTICLE_BATCH_TESTS_PASSED\n";
    return 0;
}
