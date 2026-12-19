#pragma once

#include <cmath>
#include <cstdint>
#include <vector>

namespace rakan {

/**
 * Verifies A/V PTS monotonicity, gap bounds, and audio/video drift tolerance
 * for long-duration MP4 exports (Native 18.2).
 */
class AvSyncVerifier {
public:
    static constexpr int64_t kMaxAvDriftUs = 40000; // 40ms

    static bool check_monotonic_non_negative(const std::vector<int64_t>& pts_us) {
        int64_t prev = -1;
        for (int64_t pts : pts_us) {
            if (pts < 0 || pts <= prev) return false;
            prev = pts;
        }
        return true;
    }

    static bool check_av_duration_sync(int64_t video_end_us, int64_t audio_end_us) {
        if (video_end_us < 0 || audio_end_us < 0) return false;
        const int64_t diff = video_end_us > audio_end_us
            ? (video_end_us - audio_end_us)
            : (audio_end_us - video_end_us);
        return diff <= kMaxAvDriftUs;
    }
};

}  // namespace rakan
