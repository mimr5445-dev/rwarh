#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>

namespace rakan {

struct Vec3Pose {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

struct TrsKeyframe {
    float time = 0.0f;
    Vec3Pose translation{0.0f, 0.0f, 0.0f};
    Vec3Pose scale{1.0f, 1.0f, 1.0f};
};

struct JointPoseTrack {
    int32_t parent_index = -1; // -1 for root
    std::vector<TrsKeyframe> keys;
};

/**
 * Deterministic CPU reference pose evaluator for Native 15.1.
 * Evaluates local/global translations, linear keyframe interpolation,
 * play/pause/seek/loop/speed control, and two-clip pose blending.
 * Max joints capped at kMaxJoints (128).
 */
class AnimationPlayer {
public:
    static constexpr size_t kMaxJoints = 128u;

    void set_duration(float duration_sec) {
        duration_ = (duration_sec > 0.0f && std::isfinite(duration_sec)) ? duration_sec : 0.0f;
    }
    void set_loop(bool loop) { loop_ = loop; }
    void set_speed(float speed) { speed_ = std::isfinite(speed) ? speed : 1.0f; }

    void play() { playing_ = true; }
    void pause() { playing_ = false; }
    bool is_playing() const { return playing_; }

    void seek(float t) {
        if (!std::isfinite(t) || duration_ <= 0.0f) {
            time_ = 0.0f;
            return;
        }
        if (loop_) {
            float wrapped = std::fmod(t, duration_);
            if (wrapped < 0.0f) wrapped += duration_;
            time_ = wrapped;
        } else {
            time_ = std::clamp(t, 0.0f, duration_);
        }
    }

    void advance(float dt) {
        if (!playing_ || !std::isfinite(dt) || dt < 0.0f) return;
        seek(time_ + dt * speed_);
    }

    float time() const { return time_; }
    float duration() const { return duration_; }

    static Vec3Pose sample_translation(const std::vector<TrsKeyframe>& keys, float t) {
        if (keys.empty()) return {0.0f, 0.0f, 0.0f};
        if (keys.size() == 1 || t <= keys.front().time) return keys.front().translation;
        if (t >= keys.back().time) return keys.back().translation;

        for (size_t i = 0; i + 1 < keys.size(); ++i) {
            const auto& a = keys[i];
            const auto& b = keys[i + 1];
            if (t >= a.time && t <= b.time) {
                const float span = b.time - a.time;
                const float alpha = (span > 1e-6f) ? ((t - a.time) / span) : 0.0f;
                return {
                    a.translation.x + (b.translation.x - a.translation.x) * alpha,
                    a.translation.y + (b.translation.y - a.translation.y) * alpha,
                    a.translation.z + (b.translation.z - a.translation.z) * alpha,
                };
            }
        }
        return keys.back().translation;
    }

    static Vec3Pose blend(const Vec3Pose& a, const Vec3Pose& b, float weight) {
        const float w = std::clamp(std::isfinite(weight) ? weight : 0.0f, 0.0f, 1.0f);
        return {
            a.x + (b.x - a.x) * w,
            a.y + (b.y - a.y) * w,
            a.z + (b.z - a.z) * w,
        };
    }

    static bool evaluate_global_translations(const std::vector<JointPoseTrack>& tracks,
                                             float t,
                                             std::vector<Vec3Pose>& out_global) {
        if (tracks.size() > kMaxJoints) return false;
        out_global.assign(tracks.size(), {0.0f, 0.0f, 0.0f});
        for (size_t i = 0; i < tracks.size(); ++i) {
            const Vec3Pose local = sample_translation(tracks[i].keys, t);
            const int32_t parent = tracks[i].parent_index;
            if (parent < 0) {
                out_global[i] = local;
            } else if (static_cast<size_t>(parent) < i) {
                out_global[i] = {
                    out_global[parent].x + local.x,
                    out_global[parent].y + local.y,
                    out_global[parent].z + local.z,
                };
            } else {
                return false; // Parent must precede child
            }
            if (!std::isfinite(out_global[i].x) ||
                !std::isfinite(out_global[i].y) ||
                !std::isfinite(out_global[i].z)) {
                return false;
            }
        }
        return true;
    }

private:
    float duration_ = 0.0f;
    float time_ = 0.0f;
    float speed_ = 1.0f;
    bool loop_ = true;
    bool playing_ = false;
};

}  // namespace rakan
