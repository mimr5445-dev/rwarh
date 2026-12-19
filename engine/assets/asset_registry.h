#pragma once

#include <cstdint>
#include <string>
#include <unordered_map>

namespace rakan {

enum class AssetType : uint8_t {
    Unknown = 0,
    ModelGlb = 1,
    Texture = 2,
    Audio = 3,
    Animation = 4,
    SceneJson = 5,
};

struct AssetRecord {
    std::string id;
    AssetType type = AssetType::Unknown;
    std::string path;
    std::string license;
    std::string sha256;
    uint32_t version = 1;
    uint64_t size_bytes = 0;
};

/**
 * Local asset manifest registry enforcing unique published IDs.
 */
class AssetRegistry {
public:
    bool register_asset(AssetRecord record) {
        if (record.id.empty() || record.path.empty()) return false;
        if (records_.find(record.id) != records_.end()) return false;
        const std::string key = record.id;
        records_.emplace(key, std::move(record));
        return true;
    }

    const AssetRecord* find(const std::string& id) const {
        auto it = records_.find(id);
        return it == records_.end() ? nullptr : &it->second;
    }

    bool remove(const std::string& id) {
        return records_.erase(id) > 0;
    }

    std::size_t count() const {
        return records_.size();
    }

private:
    std::unordered_map<std::string, AssetRecord> records_;
};

}  // namespace rakan
