#include "../timeline/scenario_dispatcher.h"

#include <cassert>
#include <iostream>

int main() {
    // 1. v4 fixture passes through dispatcher
    rakan::ScenarioTimeline tl_v4;
    assert(tl_v4.set_schema_version(4));
    assert(tl_v4.add_event({"ev1", "camera", 0.0, 2.0, "main_cam"}));
    assert(tl_v4.add_event({"ev2", "animation", 0.5, 3.0, "hero_01"}));
    assert(tl_v4.add_event({"ev3", "script_exec", 0.0, 2.0, "hero_01"}));
    assert(tl_v4.add_event({"ev4", "audio", 0.0, 2.0, "../secret.wav"}));

    rakan::ScenarioDispatcher dispatcher;
    const auto r1 = dispatcher.dispatch_at(tl_v4, 1.0);
    assert(r1.size() == 4);
    assert(r1[0].status == rakan::DispatchStatus::Applied);
    assert(r1[1].status == rakan::DispatchStatus::Applied);
    assert(r1[2].status == rakan::DispatchStatus::RejectedUnsupportedType);
    assert(r1[3].status == rakan::DispatchStatus::RejectedInvalidField);
    assert(dispatcher.applied_count() == 2);

    // 2. Idempotency: re-dispatching at the same time does not duplicate side effects
    const auto r2 = dispatcher.dispatch_at(tl_v4, 1.0);
    assert(r2[0].status == rakan::DispatchStatus::SkippedDuplicate);
    assert(r2[1].status == rakan::DispatchStatus::SkippedDuplicate);
    assert(dispatcher.applied_count() == 2);

    // 3. Reset & v5 fixture
    dispatcher.reset();
    assert(dispatcher.applied_count() == 0);
    rakan::ScenarioTimeline tl_v5;
    assert(tl_v5.set_schema_version(5));
    assert(tl_v5.add_event({"v5_fx", "vfx", 0.0, 1.5, "smoke_01"}));
    const auto r3 = dispatcher.dispatch_at(tl_v5, 0.5);
    assert(r3.size() == 1 && r3[0].status == rakan::DispatchStatus::Applied);

    std::cout << "SCENARIO_DISPATCHER_TESTS_PASSED\n";
    return 0;
}
