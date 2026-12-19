#pragma once

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan {

enum class AudioChannel : uint8_t {
    Dialogue = 0,
    Music = 1,
    Sfx = 2,
};

struct AudioCue {
    std::string asset_id;
    AudioChannel channel = AudioChannel::Sfx;
    double start_sec = 0.0;
    double duration_sec = 1.0;
    float base_volume = 1.0f;
    double fade_in_sec = 0.0;
    double fade_out_sec = 0.0;

    float effective_volume(double sim_time) const {
        if (duration_sec <= 0.0 || base_volume <= 0.0f) return 0.0f;
        const double local = sim_time - start_sec;
        if (local < 0.0 || local > duration_sec) return 0.0f;

        double gain = 1.0;
        if (fade_in_sec > 0.0 && local < fade_in_sec) {
            gain = std::min(gain, local / fade_in_sec);
        }
        const double remaining = duration_sec - local;
        if (fade_out_sec > 0.0 && remaining < fade_out_sec) {
            gain = std::min(gain, remaining / fade_out_sec);
        }
        return static_cast<float>(std::clamp(gain, 0.0, 1.0)) * base_volume;
    }
};

class AudioTimeline {
public:
    std::vector<AudioCue> cues;

    std::size_t active_count(double sim_time) const {
        std::size_t count = 0;
        for (const auto& cue : cues) {
            if (cue.effective_volume(sim_time) > 0.0f) ++count;
        }
        return count;
    }
};

}  // namespace rakan
