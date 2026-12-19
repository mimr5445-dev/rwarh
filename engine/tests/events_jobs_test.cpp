#include "../core/event_bus.h"
#include "../core/job_queue.h"

#include <cassert>
#include <iostream>
#include <vector>

int main() {
    // 1. EventBus
    rakan::EventBus bus;
    int seen = 0;
    uint64_t last_entity = 0;
    bus.subscribe("entity.created", [&](const rakan::EngineEvent& e) {
        ++seen;
        last_entity = e.entity_id;
    });

    bus.emit({"entity.created", 42, 0.0});
    bus.emit({"other.event", 99, 0.0});
    assert(seen == 1);
    assert(last_entity == 42);

    bus.clear();
    bus.emit({"entity.created", 43, 0.0});
    assert(seen == 1);

    // 2. JobQueue FIFO order
    rakan::JobQueue queue;
    std::vector<int> order;
    queue.enqueue([&]() { order.push_back(1); });
    queue.enqueue([&]() { order.push_back(2); });
    queue.enqueue([&]() { order.push_back(3); });
    assert(queue.pending() == 3);
    assert(queue.drain() == 3);
    assert(queue.pending() == 0);
    assert((order == std::vector<int>{1, 2, 3}));

    std::cout << "EVENTS_JOBS_TESTS_PASSED\n";
    return 0;
}
