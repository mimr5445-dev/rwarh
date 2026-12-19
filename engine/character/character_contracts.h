#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

inline constexpr uint32_t kCharacterSchemaVersion = 1;

enum class LifecycleState : uint8_t {
    Unloaded = 0,
    Loading,
    Ready,
    Updating,
    Error
};

struct AssetRef {
    std::string id;
    std::string contentHash; // SHA-256 hex or content-addressed key
    std::string kind;        // "geometry" | "morph" | "rig" | "material" | "animation"
    uint32_t schemaVersion = kCharacterSchemaVersion;
};

struct CharacterOverride {
    std::string paramKey;    // e.g. "body.height", "face.jaw_width", "outfit.primary_color"
    float value = 0.0f;
};

struct CharacterDefinition {
    uint32_t schemaVersion = kCharacterSchemaVersion;
    std::string id;
    std::string displayName;
    AssetRef baseMesh;
    AssetRef rig;
    std::vector<AssetRef> morphTargets;
    std::vector<AssetRef> materials;
    std::vector<CharacterOverride> defaultOverrides;

    bool isValid(std::string* outError = nullptr) const {
        if (schemaVersion != kCharacterSchemaVersion) {
            if (outError) *outError = "unsupported_schema_version";
            return false;
        }
        if (id.empty() || displayName.empty()) {
            if (outError) *outError = "missing_id_or_name";
            return false;
        }
        if (baseMesh.id.empty() || baseMesh.contentHash.empty()) {
            if (outError) *outError = "missing_base_mesh_ref";
            return false;
        }
        if (rig.id.empty() || rig.contentHash.empty()) {
            if (outError) *outError = "missing_rig_ref";
            return false;
        }
        return true;
    }
};

struct CharacterInstance {
    std::string instanceId;
    std::string definitionId;
    LifecycleState state = LifecycleState::Unloaded;
    std::vector<CharacterOverride> overrides;

    void setOverride(const std::string& key, float value) {
        for (auto& o : overrides) {
            if (o.paramKey == key) {
                o.value = value;
                return;
            }
        }
        overrides.push_back(CharacterOverride{key, value});
    }

    float getOverride(const std::string& key, float fallback = 0.0f) const {
        for (const auto& o : overrides) {
            if (o.paramKey == key) return o.value;
        }
        return fallback;
    }
};

class SharedAssetLibrary {
public:
    bool registerAsset(const AssetRef& ref) {
        if (ref.contentHash.empty()) return false;
        for (const auto& existing : assets_) {
            if (existing.contentHash == ref.contentHash) {
                return false; // Deduplicated: already registered
            }
        }
        assets_.push_back(ref);
        return true;
    }

    const AssetRef* findByHash(const std::string& hash) const {
        for (const auto& existing : assets_) {
            if (existing.contentHash == hash) return &existing;
        }
        return nullptr;
    }

    size_t count() const { return assets_.size(); }

private:
    std::vector<AssetRef> assets_;
};

} // namespace rakan::character
