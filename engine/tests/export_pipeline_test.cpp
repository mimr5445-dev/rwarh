#include "../core/export_pipeline.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::ExportSettings s{1280, 720, 30, 6000, 1.0};
    rakan::ExportCancellation cancel;

    // 1. Complete export with strictly increasing PTS
    int64_t prev_pts = -1;
    const auto ok = rakan::ExportPipeline::run(s, cancel, [&](int64_t /*idx*/, int64_t pts) {
        assert(pts > prev_pts);
        prev_pts = pts;
        return true;
    });
    assert(ok.status == rakan::ExportStatus::Completed);
    assert(ok.frames_encoded == 30);

    // 2. Safe cancellation stops mid-export without reporting Completed
    rakan::ExportCancellation cancel2;
    const auto stopped = rakan::ExportPipeline::run(s, cancel2, [&](int64_t idx, int64_t /*pts*/) {
        if (idx == 9) cancel2.request_cancel();
        return true;
    });
    assert(stopped.status == rakan::ExportStatus::Cancelled);
    assert(stopped.frames_encoded == 10);

    // 3. Invalid settings rejected
    rakan::ExportSettings bad{0, 720, 30, 6000, 1.0};
    const auto inv = rakan::ExportPipeline::run(bad, cancel, [](int64_t, int64_t) { return true; });
    assert(inv.status == rakan::ExportStatus::InvalidSettings);

    std::cout << "EXPORT_PIPELINE_TESTS_PASSED\n";
    return 0;
}
