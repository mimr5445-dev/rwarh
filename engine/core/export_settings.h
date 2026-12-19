#pragma once

#include <atomic>
#include <cstdint>

namespace rakan {

struct ExportSettings {
    int32_t width = 1280;
    int32_t height = 720;
    int32_t fps = 30;
    int32_t bitrate_kbps = 6000;
    double duration_sec = 10.0;

    bool is_valid() const {
        return width > 0 && height > 0 && (fps == 24 || fps == 30 || fps == 60) &&
               bitrate_kbps >= 500 && duration_sec > 0.0;
    }

    int64_t total_frames() const {
        return is_valid() ? static_cast<int64_t>(duration_sec * fps) : 0;
    }
};

struct ExportCancellation {
    std::atomic<bool> cancelled{false};

    void request_cancel() { cancelled.store(true); }
    bool is_cancelled() const { return cancelled.load(); }
};

}  // namespace rakan
