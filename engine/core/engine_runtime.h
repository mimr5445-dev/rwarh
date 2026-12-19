#pragma once

#include <algorithm>
#include <cstddef>
#include <cstdint>

namespace rakan {

/**
 * Unified fixed-timestep (1/60s) runtime loop coordinating simulation clock,
 * pause/resume lifecycle, clamped delta spikes, and memory trim events.
 */
class EngineRuntime {
public:
    static constexpr double kFixedDt = 1.0 / 60.0;
    static constexpr double kMaxDeltaSec = 0.25;

    void pause() { paused_ = true; }
    void resume() { paused_ = false; }
    bool is_paused() const { return paused_; }

    size_t step(double raw_delta_sec) {
        if (paused_ || raw_delta_sec <= 0.0) return 0;
        const double dt = std::min(raw_delta_sec, kMaxDeltaSec);
        accumulator_ += dt;
        size_t ticks = 0;
        while (accumulator_ >= kFixedDt) {
            accumulator_ -= kFixedDt;
            sim_time_ += kFixedDt;
            ++tick_count_;
            ++ticks;
        }
        return ticks;
    }

    void on_trim_memory() {
        accumulator_ = 0.0;
        ++trim_events_;
    }

    double sim_time() const { return sim_time_; }
    uint64_t tick_count() const { return tick_count_; }
    uint64_t trim_events() const { return trim_events_; }

private:
    bool paused_ = false;
    double accumulator_ = 0.0;
    double sim_time_ = 0.0;
    uint64_t tick_count_ = 0;
    uint64_t trim_events_ = 0;
};

}  // namespace rakan
