#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace rakan {

/**
 * Synchronizes Android audio playback position against scene sim_time,
 * computing drift correction, fade envelope gain, and audio-focus ducking (Native 17.1).
 */
class AudioClockSync {
public:
    static constexpr double kMaxAcceptableDriftSec = 0.04; // 40ms

    void set_sim_time(double sim_time_sec) {
        if (std::isfinite(sim_time_sec) && sim_time_sec >= 0.0) sim_time_ = sim_time_sec;
    }

    void set_audio_time(double audio_time_sec) {
        if (std::isfinite(audio_time_sec) && audio_time_sec >= 0.0) audio_time_ = audio_time_sec;
    }

    void set_focus_ducked(bool ducked) { focus_ducked_ = ducked; }

    double drift_sec() const { return sim_time_ - audio_time_; }
    bool needs_resync() const { return std::fabs(drift_sec()) > kMaxAcceptableDriftSec; }

    static float fade_gain(double t, double start, double end, double fade_in, double fade_out) {
        if (t < start || t > end) return 0.0f;
        float gain = 1.0f;
        if (fade_in > 1e-6 && t - start < fade_in) {
            gain = static_cast<float>((t - start) / fade_in);
        }
        if (fade_out > 1e-6 && end - t < fade_out) {
            gain = std::min(gain, static_cast<float>((end - t) / fade_out));
        }
        return std::clamp(gain, 0.0f, 1.0f);
    }

    float effective_volume(float base_volume, double fade_envelope) const {
        const float focus_scale = focus_ducked_ ? 0.25f : 1.0f;
        return std::clamp(base_volume * static_cast<float>(fade_envelope) * focus_scale, 0.0f, 1.0f);
    }

private:
    double sim_time_ = 0.0;
    double audio_time_ = 0.0;
    bool focus_ducked_ = false;
};

}  // namespace rakan
