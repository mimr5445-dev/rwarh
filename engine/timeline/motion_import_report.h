#pragma once

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan {

struct MotionEventRecord {
    std::string id;
    std::string type;
    double time_sec = 0.0;
};

struct MotionImportReport {
    bool schema_supported = false;
    uint32_t schema_version = 0;
    size_t accepted_count = 0;
    std::vector<std::string> unsupported_types;
    std::vector<MotionEventRecord> sorted_events;
};

/**
 * Deterministic rakan.motion v4/v5 importer with explicit allowlist reporting (Native 17.2).
 * Never executes scripts/expressions; preserves event IDs and reports unsupported types.
 */
class MotionImporter {
public:
    static bool is_supported_type(const std::string& type) {
        return type == "scene.spawn" ||
               type == "camera.cut" ||
               type == "camera.orbit" ||
               type == "anim.play" ||
               type == "physics.impulse" ||
               type == "audio.play" ||
               type == "vfx.emit";
    }

    static MotionImportReport import_events(uint32_t schema_version,
                                            const std::vector<MotionEventRecord>& raw_events) {
        MotionImportReport report;
        report.schema_version = schema_version;
        if (schema_version != 4u && schema_version != 5u) {
            report.schema_supported = false;
            return report;
        }
        report.schema_supported = true;

        for (const auto& ev : raw_events) {
            if (ev.id.empty() || ev.time_sec < 0.0) continue;
            if (!is_supported_type(ev.type)) {
                report.unsupported_types.push_back(ev.type);
                continue;
            }
            report.sorted_events.push_back(ev);
        }

        std::stable_sort(report.sorted_events.begin(), report.sorted_events.end(),
                         [](const MotionEventRecord& a, const MotionEventRecord& b) {
                             return a.time_sec < b.time_sec;
                         });
        report.accepted_count = report.sorted_events.size();
        return report;
    }
};

}  // namespace rakan
