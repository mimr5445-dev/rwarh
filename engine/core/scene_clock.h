#pragma once

#include <algorithm>
#include <cstdint>

namespace rakan {

/**
 * Fixed-timestep simulation clock decoupled from variable render FPS.
 */
class SceneClock {
public:
    explicit SceneClock(double fixed_dt = 1.0 / 60.0, double max_frame_dt = 0.25)
        : fixed_dt_(fixed_dt > 0.0 ? fixed_dt : (1.0 / 60.0)),
          max_frame_dt_(max_frame_dt > 0.0 ? max_frame_dt : 0.25) {}

    // Advances the clock by frame_dt (seconds) and returns how many fixed steps are due.
    int32_t advance(double frame_dt) {
        if (paused_ || frame_dt <= 0.0) return 0;
        const double clamped = std::min(frame_dt, max_frame_dt_);
        accumulator_ += clamped;
        int32_t steps = 0;
        while (accumulator_ + 1e-12 >= fixed_dt_) {
            accumulator_ -= fixed_dt_;
            sim_time_ += fixed_dt_;
            ++steps;
        }
        return steps;
    }

    void set_paused(bool paused) { paused_ = paused; }
    bool is_paused() const { return paused_; }
    double fixed_dt() const { return fixed_dt_; }
    double sim_time() const { return sim_time_; }
    double alpha() const { return accumulator_ / fixed_dt_; }

private:
    double fixed_dt_;
    double max_frame_dt_;
    double accumulator_ = 0.0;
    double sim_time_ = 0.0;
    bool paused_ = false;
};

}  // namespace rakan
