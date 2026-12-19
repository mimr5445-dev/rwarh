#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace rakan {

struct TimelineEvent {
    std::string id;
    std::string type;
    double start_sec = 0.0;
    double end_sec = 0.0;
    std::string target_id;
};

/**
 * Data-only scenario timeline matching rakan.motion schema versions 4 and 5.
 * Never executes arbitrary code from scenario payloads.
 */
class ScenarioTimeline {
public:
    bool set_schema_version(int32_t version) {
        if (version != 4 && version != 5) return false;
        schema_version_ = version;
        return true;
    }

    int32_t schema_version() const { return schema_version_; }

    bool add_event(TimelineEvent event) {
        if (event.id.empty() || event.type.empty() || event.end_sec < event.start_sec) {
            return false;
        }
        events_.push_back(std::move(event));
        return true;
    }

    std::vector<const TimelineEvent*> active_at(double sim_time) const {
        std::vector<const TimelineEvent*> out;
        for (const auto& ev : events_) {
            if (sim_time >= ev.start_sec && sim_time <= ev.end_sec) {
                out.push_back(&ev);
            }
        }
        return out;
    }

    std::size_t event_count() const { return events_.size(); }

private:
    int32_t schema_version_ = 4;
    std::vector<TimelineEvent> events_;
};

}  // namespace rakan
