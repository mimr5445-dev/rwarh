#pragma once

#include <cstdint>
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

namespace rakan {

struct EngineEvent {
    std::string type;
    uint64_t entity_id = 0;
    double value = 0.0;
};

using EventListener = std::function<void(const EngineEvent&)>;

/**
 * Simple synchronous event bus with no exceptions.
 */
class EventBus {
public:
    uint64_t subscribe(const std::string& type, EventListener listener) {
        const uint64_t id = next_id_++;
        listeners_[type].push_back({id, std::move(listener)});
        return id;
    }

    void emit(const EngineEvent& event) const {
        auto it = listeners_.find(event.type);
        if (it == listeners_.end()) return;
        for (const auto& entry : it->second) {
            if (entry.fn) entry.fn(event);
        }
    }

    void clear() {
        listeners_.clear();
    }

private:
    struct Entry {
        uint64_t id;
        EventListener fn;
    };

    uint64_t next_id_ = 1;
    std::unordered_map<std::string, std::vector<Entry>> listeners_;
};

}  // namespace rakan
