#pragma once

#include <algorithm>
#include <cstdint>
#include <string>

namespace rakan {

enum class AudioState : uint8_t {
    Stopped = 0,
    Playing = 1,
    Paused = 2,
};

/**
 * Platform-independent audio backend contract for syncing local audio clips
 * with the engine's deterministic sim_time clock.
 */
class AudioBackend {
public:
    virtual ~AudioBackend() = default;
    virtual bool play(const std::string& clip_path, double sim_time_sec) = 0;
    virtual void pause() = 0;
    virtual void resume() = 0;
    virtual void stop() = 0;
    virtual void seek(double sim_time_sec) = 0;
    virtual void set_volume(float volume) = 0;
    virtual AudioState state() const = 0;
    virtual double position_sec() const = 0;
};

/**
 * Deterministic in-memory backend for host unit tests and headless builds.
 */
class NullAudioBackend final : public AudioBackend {
public:
    bool play(const std::string& clip_path, double sim_time_sec) override {
        if (clip_path.empty() || sim_time_sec < 0.0) return false;
        // Reject path traversal
        if (clip_path.find("..") != std::string::npos) return false;
        clip_ = clip_path;
        pos_ = sim_time_sec;
        state_ = AudioState::Playing;
        return true;
    }

    void pause() override {
        if (state_ == AudioState::Playing) state_ = AudioState::Paused;
    }

    void resume() override {
        if (state_ == AudioState::Paused) state_ = AudioState::Playing;
    }

    void stop() override {
        state_ = AudioState::Stopped;
        pos_ = 0.0;
    }

    void seek(double sim_time_sec) override {
        pos_ = std::max(0.0, sim_time_sec);
    }

    void set_volume(float volume) override {
        volume_ = std::clamp(volume, 0.0f, 1.0f);
    }

    AudioState state() const override { return state_; }
    double position_sec() const override { return pos_; }
    float volume() const { return volume_; }

private:
    std::string clip_;
    double pos_ = 0.0;
    float volume_ = 1.0f;
    AudioState state_ = AudioState::Stopped;
};

}  // namespace rakan
