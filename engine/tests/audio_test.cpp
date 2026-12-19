#include "../audio/audio_timeline.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    rakan::AudioTimeline timeline;
    timeline.cues.push_back({"bgm_epic", rakan::AudioChannel::Music, 1.0, 4.0, 0.8f, 1.0, 1.0});

    assert(timeline.cues[0].effective_volume(0.5) == 0.0f);
    assert(std::fabs(timeline.cues[0].effective_volume(1.5) - 0.4f) < 1e-4f);
    assert(std::fabs(timeline.cues[0].effective_volume(3.0) - 0.8f) < 1e-4f);
    assert(std::fabs(timeline.cues[0].effective_volume(4.5) - 0.4f) < 1e-4f);
    assert(timeline.cues[0].effective_volume(5.5) == 0.0f);

    assert(timeline.active_count(0.0) == 0);
    assert(timeline.active_count(3.0) == 1);

    std::cout << "AUDIO_TESTS_PASSED\n";
    return 0;
}
