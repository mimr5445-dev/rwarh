#pragma once

#include "scenario_timeline.h"

#include <cstdint>
#include <string>
#include <unordered_set>
#include <vector>

namespace rakan {

enum class DispatchStatus : uint8_t {
    Applied = 0,
    SkippedDuplicate = 1,
    RejectedUnsupportedType = 2,
    RejectedInvalidField = 3,
};

struct DispatchResult {
    std::string event_id;
    std::string type;
    DispatchStatus status;
};

/**
 * Safe allowlist-based dispatcher converting rakan.motion v4/v5 ScenarioTimeline
 * events into bounded engine commands without executing code or arbitrary paths.
 */
class ScenarioDispatcher {
public:
    static bool is_allowed_type(const std::string& type) {
        return type == "scene" || type == "entity" || type == "animation" ||
               type == "camera" || type == "audio" || type == "vfx";
    }

    static bool is_safe_target(const std::string& target) {
        if (target.empty() || target.size() > 128) return false;
        // Reject path traversal or shell/script-like characters.
        return target.find("..") == std::string::npos &&
               target.find('/') == std::string::npos &&
               target.find('\\') == std::string::npos &&
               target.find(';') == std::string::npos;
    }

    std::vector<DispatchResult> dispatch_at(const ScenarioTimeline& timeline, double sim_time) {
        std::vector<DispatchResult> results;
        const auto active = timeline.active_at(sim_time);
        for (const auto* ev : active) {
            if (!is_allowed_type(ev->type)) {
                results.push_back({ev->id, ev->type, DispatchStatus::RejectedUnsupportedType});
                continue;
            }
            if (!is_safe_target(ev->target_id)) {
                results.push_back({ev->id, ev->type, DispatchStatus::RejectedInvalidField});
                continue;
            }
            if (applied_ids_.find(ev->id) != applied_ids_.end()) {
                results.push_back({ev->id, ev->type, DispatchStatus::SkippedDuplicate});
                continue;
            }
            applied_ids_.insert(ev->id);
            results.push_back({ev->id, ev->type, DispatchStatus::Applied});
        }
        return results;
    }

    // Clears applied state for clean seek/replay without leaking side effects.
    void reset() {
        applied_ids_.clear();
    }

    std::size_t applied_count() const {
        return applied_ids_.size();
    }

private:
    std::unordered_set<std::string> applied_ids_;
};

}  // namespace rakan
