#pragma once

#include <cstdint>
#include <string>

namespace rakan {

enum class ExportState : uint8_t {
    Idle = 0,
    Encoding = 1,
    Completed = 2,
    Cancelled = 3,
    Failed = 4,
};

/**
 * Pure C++20 export session state machine for MediaCodec/MediaMuxer MP4 output (Native 18.1).
 * Enforces monotonic PTS, safe cancellation, and partial-file cleanup flagging.
 */
class ExportSession {
public:
    bool begin(uint32_t total_frames, uint32_t fps) {
        if (state_ == ExportState::Encoding || total_frames == 0 || fps == 0) return false;
        total_frames_ = total_frames;
        fps_ = fps;
        encoded_frames_ = 0;
        last_pts_us_ = -1;
        partial_file_needs_cleanup_ = false;
        state_ = ExportState::Encoding;
        return true;
    }

    bool submit_frame(int64_t pts_us) {
        if (state_ != ExportState::Encoding || pts_us <= last_pts_us_) return false;
        last_pts_us_ = pts_us;
        ++encoded_frames_;
        return true;
    }

    void finish() {
        if (state_ != ExportState::Encoding) return;
        if (encoded_frames_ == total_frames_) {
            state_ = ExportState::Completed;
        } else {
            state_ = ExportState::Failed;
            partial_file_needs_cleanup_ = true;
        }
    }

    void cancel() {
        if (state_ != ExportState::Encoding) return;
        state_ = ExportState::Cancelled;
        partial_file_needs_cleanup_ = true;
    }

    float progress() const {
        if (total_frames_ == 0) return 0.0f;
        return static_cast<float>(encoded_frames_) / static_cast<float>(total_frames_);
    }

    ExportState state() const { return state_; }
    bool partial_file_needs_cleanup() const { return partial_file_needs_cleanup_; }
    uint32_t encoded_frames() const { return encoded_frames_; }

private:
    ExportState state_ = ExportState::Idle;
    uint32_t total_frames_ = 0;
    uint32_t fps_ = 30;
    uint32_t encoded_frames_ = 0;
    int64_t last_pts_us_ = -1;
    bool partial_file_needs_cleanup_ = false;
};

}  // namespace rakan
