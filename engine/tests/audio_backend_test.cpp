#include "../audio/audio_backend.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    rakan::NullAudioBackend audio;
    assert(audio.state() == rakan::AudioState::Stopped);

    // 1. Reject unsafe path traversal
    assert(!audio.play("../secret.wav", 0.0));
    assert(audio.state() == rakan::AudioState::Stopped);

    // 2. Normal playback lifecycle
    assert(audio.play("sfx/step.wav", 1.5));
    assert(audio.state() == rakan::AudioState::Playing);
    assert(std::fabs(audio.position_sec() - 1.5) < 1e-6);

    audio.pause();
    assert(audio.state() == rakan::AudioState::Paused);
    audio.resume();
    assert(audio.state() == rakan::AudioState::Playing);

    audio.seek(3.25);
    assert(std::fabs(audio.position_sec() - 3.25) < 1e-6);
    audio.seek(-5.0);
    assert(audio.position_sec() == 0.0);

    audio.set_volume(2.0f);
    assert(audio.volume() == 1.0f);
    audio.stop();
    assert(audio.state() == rakan::AudioState::Stopped);

    std::cout << "AUDIO_BACKEND_TESTS_PASSED\n";
    return 0;
}
