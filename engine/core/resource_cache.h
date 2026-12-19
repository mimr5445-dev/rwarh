#pragma once

#include <cstdint>
#include <string>
#include <unordered_map>

namespace rakan {

/**
 * Tracks loaded resource byte usage against a memory budget.
 * Supports explicit trim() for Android onTrimMemory events.
 */
class ResourceCache {
public:
    explicit ResourceCache(uint64_t budget_bytes) : budget_bytes_(budget_bytes) {}

    bool track(const std::string& key, uint64_t bytes) {
        if (key.empty() || bytes == 0) return false;
        if (used_bytes_ + bytes > budget_bytes_) return false;
        auto it = entries_.find(key);
        if (it != entries_.end()) {
            used_bytes_ -= it->second;
            it->second = bytes;
        } else {
            entries_.emplace(key, bytes);
        }
        used_bytes_ += bytes;
        return true;
    }

    bool release(const std::string& key) {
        auto it = entries_.find(key);
        if (it == entries_.end()) return false;
        used_bytes_ -= it->second;
        entries_.erase(it);
        return true;
    }

    void trim_all() {
        entries_.clear();
        used_bytes_ = 0;
    }

    uint64_t used_bytes() const { return used_bytes_; }
    uint64_t budget_bytes() const { return budget_bytes_; }
    std::size_t entry_count() const { return entries_.size(); }

private:
    uint64_t budget_bytes_;
    uint64_t used_bytes_ = 0;
    std::unordered_map<std::string, uint64_t> entries_;
};

}  // namespace rakan
