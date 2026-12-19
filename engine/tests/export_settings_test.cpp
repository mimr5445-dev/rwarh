#include "../core/export_settings.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::ExportSettings s;
    assert(s.is_valid());
    assert(s.total_frames() == 300);

    s.fps = 45;
    assert(!s.is_valid());
    assert(s.total_frames() == 0);

    rakan::ExportCancellation cancel;
    assert(!cancel.is_cancelled());
    cancel.request_cancel();
    assert(cancel.is_cancelled());

    std::cout << "EXPORT_SETTINGS_TESTS_PASSED\n";
    return 0;
}
