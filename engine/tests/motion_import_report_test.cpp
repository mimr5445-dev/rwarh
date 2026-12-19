#include <cassert>
#include <cstdio>

#include "../timeline/motion_import_report.h"

int main() {
    // 1. Reject unsupported schema version
    auto bad = rakan::MotionImporter::import_events(3u, {{"e1", "camera.cut", 1.0}});
    assert(!bad.schema_supported);

    // 2. Accept v4/v5, preserve IDs, sort deterministically, report unsupported types
    std::vector<rakan::MotionEventRecord> events = {
        {"e2", "audio.play", 2.0},
        {"e_bad", "script.eval", 0.5},
        {"e1", "camera.cut", 1.0},
        {"e3", "vfx.emit", 1.0},
    };
    auto report = rakan::MotionImporter::import_events(5u, events);
    assert(report.schema_supported);
    assert(report.accepted_count == 3);
    assert(report.unsupported_types.size() == 1);
    assert(report.unsupported_types[0] == "script.eval");
    assert(report.sorted_events[0].id == "e1");
    assert(report.sorted_events[1].id == "e3");
    assert(report.sorted_events[2].id == "e2");

    std::printf("MOTION_IMPORT_REPORT_TESTS_PASSED\n");
    return 0;
}
