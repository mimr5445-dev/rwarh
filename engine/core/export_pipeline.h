#pragma once

#include "export_settings.h"

#include <cstdint>
#include <functional>

namespace rakan {

enum class ExportStatus : uint8_t {
    Completed = 0,
    Cancelled = 1,
    InvalidSettings = 2,
};

struct ExportResult {
    ExportStatus status = ExportStatus::InvalidSettings;
    int64_t frames_encoded = 0;
    int64_t last_pts_us = 0;
};

/**
 * Deterministic export pipeline driver computing frame PTS in microseconds
 * and honoring thread-safe cancellation without marking partial output complete.
 */
class ExportPipeline {
public:
    using FrameCallback = std::function<bool(int64_t frame_index, int64_t pts_us)>;

    static ExportResult run(const ExportSettings& settings,
                            const ExportCancellation& cancel,
                            const FrameCallback& on_frame) {
        if (!settings.is_valid() || !on_frame) {
            return {ExportStatus::InvalidSettings, 0, 0};
        }
        const int64_t total = settings.total_frames();
        const int64_t frame_duration_us = 1'000'000LL / settings.fps;
        int64_t encoded = 0;
        int64_t last_pts = 0;

        for (int64_t i = 0; i < total; ++i) {
            if (cancel.is_cancelled()) {
                return {ExportStatus::Cancelled, encoded, last_pts};
            }
            const int64_t pts_us = i * frame_duration_us;
            if (!on_frame(i, pts_us)) {
                return {ExportStatus::Cancelled, encoded, last_pts};
            }
            ++encoded;
            last_pts = pts_us;
        }
        return {ExportStatus::Completed, encoded, last_pts};
    }
};

}  // namespace rakan
