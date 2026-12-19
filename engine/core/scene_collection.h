#pragma once

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan {

struct SceneEntry {
    std::string id;
    std::string name;
    std::string studio_profile;
    bool dirty = false;
};

/**
 * Multi-scene project workspace manager (Native 17.3).
 * Supports create, rename, duplicate, delete, and dirty-state tracking offline.
 */
class SceneCollection {
public:
    bool create(std::string id, std::string name, std::string studio_profile) {
        if (id.empty() || find_index(id) >= 0) return false;
        scenes_.push_back({std::move(id), std::move(name), std::move(studio_profile), true});
        return true;
    }

    bool rename(const std::string& id, const std::string& new_name) {
        const int idx = find_index(id);
        if (idx < 0 || new_name.empty()) return false;
        scenes_[static_cast<size_t>(idx)].name = new_name;
        scenes_[static_cast<size_t>(idx)].dirty = true;
        return true;
    }

    bool duplicate(const std::string& src_id, const std::string& new_id) {
        const int idx = find_index(src_id);
        if (idx < 0 || new_id.empty() || find_index(new_id) >= 0) return false;
        SceneEntry copy = scenes_[static_cast<size_t>(idx)];
        copy.id = new_id;
        copy.dirty = true;
        scenes_.push_back(std::move(copy));
        return true;
    }

    bool remove(const std::string& id) {
        const int idx = find_index(id);
        if (idx < 0) return false;
        scenes_.erase(scenes_.begin() + idx);
        return true;
    }

    void mark_all_saved() {
        for (auto& s : scenes_) s.dirty = false;
    }

    bool has_unsaved_changes() const {
        for (const auto& s : scenes_) {
            if (s.dirty) return true;
        }
        return false;
    }

    size_t count() const { return scenes_.size(); }

    const SceneEntry* find(const std::string& id) const {
        const int idx = find_index(id);
        return idx >= 0 ? &scenes_[static_cast<size_t>(idx)] : nullptr;
    }

private:
    int find_index(const std::string& id) const {
        for (size_t i = 0; i < scenes_.size(); ++i) {
            if (scenes_[i].id == id) return static_cast<int>(i);
        }
        return -1;
    }

    std::vector<SceneEntry> scenes_;
};

}  // namespace rakan
