#include <cassert>
#include <cmath>
#include <cstdio>

#include "../audio/audio_clock_sync.h"

int main() {
    rakan::AudioClockSync sync;
    sync.set_sim_time(1.00);
    sync.set_audio_time(0.98);
    assert(!sync.needs_resync());

    sync.set_audio_time(0.90);
    assert(sync.needs_resync());
    assert(std::fabs(sync.drift_sec() - 0.10) < 1e-6);

    assert(std::fabs(rakan::AudioClockSync::fade_gain(0.5, 0.0, 2.0, 1.0, 1.0) - 0.5f) < 1e-4f);
    assert(std::fabs(rakan::AudioClockSync::fade_gain(1.5, 0.0, 2.0, 1.0, 1.0) - 0.5f) < 1e-4f);
    assert(rakan::AudioClockSync::fade_gain(3.0, 0.0, 2.0, 1.0, 1.0) == 0.0f);

    sync.set_focus_ducked(true);
    assert(std::fabs(sync.effective_volume(1.0f, 1.0) - 0.25f) < 1e-4f);

    std::printf("AUDIO_CLOCK_SYNC_TESTS_PASSED\n");
    return 0;
}
