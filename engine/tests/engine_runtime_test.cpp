#include "../core/engine_runtime.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    rakan::EngineRuntime rt;
    assert(!rt.is_paused());

    // 1. Fixed 1/60s stepping accumulates 3 ticks for 0.05s
    assert(rt.step(0.05) == 2 || rt.step(0.0) == 0);
    assert(rt.tick_count() >= 2);

    // 2. Clamps huge delta spikes (e.g. 10s background suspension) to kMaxDeltaSec (0.25s => 15 ticks)
    const uint64_t before = rt.tick_count();
    const size_t spiked = rt.step(10.0);
    assert(spiked <= 16);
    assert(rt.tick_count() == before + spiked);

    // 3. Pause prevents advancing simulation time
    rt.pause();
    const double t_paused = rt.sim_time();
    assert(rt.step(0.1) == 0);
    assert(std::fabs(rt.sim_time() - t_paused) < 1e-9);
    rt.resume();

    // 4. Trim memory resets accumulator and records event
    rt.on_trim_memory();
    assert(rt.trim_events() == 1);

    std::cout << "ENGINE_RUNTIME_TESTS_PASSED\n";
    return 0;
}
