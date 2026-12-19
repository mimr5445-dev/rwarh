#include "../timeline/scenario_timeline.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::ScenarioTimeline tl;

    // Schema version validation (only 4 and 5 allowed)
    assert(tl.set_schema_version(4));
    assert(tl.set_schema_version(5));
    assert(!tl.set_schema_version(3));
    assert(!tl.set_schema_version(6));
    assert(tl.schema_version() == 5);

    // Event validation and time queries
    assert(!tl.add_event({"", "move", 0.0, 1.0, "hero"}));
    assert(!tl.add_event({"e1", "move", 2.0, 1.0, "hero"}));
    assert(tl.add_event({"e1", "move", 0.0, 2.0, "hero"}));
    assert(tl.add_event({"e2", "camera", 1.0, 3.0, "cam"}));
    assert(tl.event_count() == 2);

    assert(tl.active_at(0.5).size() == 1);
    assert(tl.active_at(1.5).size() == 2);
    assert(tl.active_at(2.5).size() == 1);
    assert(tl.active_at(4.0).empty());

    std::cout << "TIMELINE_TESTS_PASSED\n";
    return 0;
}
