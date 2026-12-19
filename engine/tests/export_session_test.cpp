#include <cassert>
#include <cmath>
#include <cstdio>

#include "../core/export_session.h"

int main() {
    rakan::ExportSession session;
    assert(session.begin(3, 30));
    assert(session.submit_frame(0));
    assert(!session.submit_frame(0)); // non-monotonic PTS rejected
    assert(session.submit_frame(33333));
    assert(session.submit_frame(66666));
    assert(std::fabs(session.progress() - 1.0f) < 1e-4f);
    session.finish();
    assert(session.state() == rakan::ExportState::Completed);
    assert(!session.partial_file_needs_cleanup());

    // Cancel marks partial file for cleanup
    assert(session.begin(10, 30));
    assert(session.submit_frame(0));
    session.cancel();
    assert(session.state() == rakan::ExportState::Cancelled);
    assert(session.partial_file_needs_cleanup());

    std::printf("EXPORT_SESSION_TESTS_PASSED\n");
    return 0;
}
