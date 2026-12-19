#pragma once

#include "humanoid_skinning.h"
#include "pbr_material.h"

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

enum class SocketId : uint8_t {
    Head = 0,
    Hair,
    Torso,
    LeftHand,
    RightHand,
    Feet,
    Accessory
};

struct AttachmentSocket {
    SocketId socket = SocketId::Torso;
    HumanoidBoneId bone = HumanoidBoneId::Chest;
    Vec3 localOffset;
    float uniformScale = 1.0f;
};

inline AttachmentSocket defaultSocket(SocketId id) {
    switch (id) {
        case SocketId::Head:      return {id, HumanoidBoneId::Head, {0.0f, 0.0f, 0.0f}, 1.0f};
        case SocketId::Hair:      return {id, HumanoidBoneId::Head, {0.0f, 0.12f, 0.0f}, 1.0f};
        case SocketId::Torso:     return {id, HumanoidBoneId::Chest, {0.0f, 0.0f, 0.0f}, 1.0f};
        case SocketId::LeftHand:  return {id, HumanoidBoneId::LeftHand, {0.0f, -0.04f, 0.0f}, 1.0f};
        case SocketId::RightHand: return {id, HumanoidBoneId::RightHand, {0.0f, -0.04f, 0.0f}, 1.0f};
        case SocketId::Feet:      return {id, HumanoidBoneId::LeftFoot, {0.0f, 0.0f, 0.0f}, 1.0f};
        case SocketId::Accessory: return {id, HumanoidBoneId::Neck, {0.0f, 0.02f, 0.06f}, 1.0f};
    }
    return {id, HumanoidBoneId::Chest, {}, 1.0f};
}

enum BodyRegionMask : uint32_t {
    kRegionNone      = 0u,
    kRegionHead      = 1u << 0,
    kRegionNeck      = 1u << 1,
    kRegionTorso     = 1u << 2,
    kRegionUpperArms = 1u << 3,
    kRegionForearms  = 1u << 4,
    kRegionHands     = 1u << 5,
    kRegionPelvis    = 1u << 6,
    kRegionThighs    = 1u << 7,
    kRegionShins     = 1u << 8,
    kRegionFeet      = 1u << 9,
};

struct BodyShapeRange {
    float minHeight = 0.75f;
    float maxHeight = 1.30f;
    float minShoulder = 0.80f;
    float maxShoulder = 1.30f;

    bool supports(const SkeletonProfile& p) const {
        return p.heightScale >= minHeight && p.heightScale <= maxHeight &&
               p.shoulderScale >= minShoulder && p.shoulderScale <= maxShoulder;
    }
};

struct AppearanceAssetEntry {
    std::string assetId;
    OutfitSlot slot = OutfitSlot::Top;
    SocketId socket = SocketId::Torso;
    std::string displayName;
    std::string sourceLicense = "Procedural-Original (RakanWS)";
    bool isHairCards = false; // Hair Cards primary mobile path; strand-based hair is research only
    uint32_t coveredBodyRegions = kRegionNone;
    float seamClearanceMm = 4.0f;
    BodyShapeRange compatibility;
    PbrMaterialParams material;
    CharacterMesh mesh;
    std::vector<rakan::VertexSkinInfluence> skinInfluences;

    size_t drawCallEstimate() const { return mesh.subMeshes.empty() ? 1u : mesh.subMeshes.size(); }
    size_t memoryBytes() const {
        return mesh.memoryBytes() + skinInfluences.size() * sizeof(rakan::VertexSkinInfluence);
    }
};

inline AppearanceAssetEntry makeModularShirtAsset(const std::string& id,
                                                  const std::string& name,
                                                  ColorRgb color,
                                                  const StandardHumanoidRig& rig,
                                                  float thicknessMm = 6.0f,
                                                  bool longSleeve = false) {
    AppearanceAssetEntry entry;
    entry.assetId = id;
    entry.slot = OutfitSlot::Top;
    entry.socket = SocketId::Torso;
    entry.displayName = name;
    entry.seamClearanceMm = std::max(2.0f, thicknessMm);
    entry.coveredBodyRegions = kRegionTorso | (longSleeve ? (kRegionUpperArms | kRegionForearms) : kRegionUpperArms);
    entry.material = makeClothPreset(id + "_mat", color, 0.76f);

    const float pad = entry.seamClearanceMm * 0.001f;
    const float sh = rig.profile.shoulderScale;
    const float h = rig.profile.heightScale;
    detail::appendBox(entry.mesh, 0.0f, 1.15f * h, 0.0f, 0.19f * sh + pad, 0.28f * h + pad, 0.11f + pad);
    detail::appendBox(entry.mesh, -0.27f * sh, 1.24f * h, 0.0f, 0.065f + pad, longSleeve ? 0.26f * h : 0.14f * h, 0.065f + pad);
    detail::appendBox(entry.mesh,  0.27f * sh, 1.24f * h, 0.0f, 0.065f + pad, longSleeve ? 0.26f * h : 0.14f * h, 0.065f + pad);
    entry.mesh.id = id;
    entry.mesh.subMeshes.push_back(SubMesh{"top", 0, static_cast<uint32_t>(entry.mesh.indices.size())});
    entry.mesh.computeNormals();
    entry.mesh.computeBounds();
    bindMeshToHumanoidRig(entry.mesh, rig, entry.skinInfluences);
    return entry;
}

inline AppearanceAssetEntry makeHairCardsAsset(const std::string& id,
                                               const std::string& name,
                                               ColorRgb color,
                                               const StandardHumanoidRig& rig,
                                               uint32_t cardCount = 6) {
    AppearanceAssetEntry entry;
    entry.assetId = id;
    entry.slot = OutfitSlot::Hair;
    entry.socket = SocketId::Hair;
    entry.displayName = name;
    entry.isHairCards = true;
    entry.seamClearanceMm = 5.0f;
    entry.material = makeHairPreset(id + "_mat", color);

    const float h = rig.profile.heightScale;
    const uint32_t safeCards = std::clamp(cardCount, 3u, 16u);
    for (uint32_t i = 0; i < safeCards; ++i) {
        const float angle = 3.14159265f * (static_cast<float>(i) / static_cast<float>(safeCards - 1)) - 1.5707963f;
        const float cx = std::sin(angle) * 0.075f;
        const float cz = -std::cos(angle) * 0.065f;
        detail::appendBox(entry.mesh, cx, 1.66f * h, cz, 0.030f, 0.065f, 0.018f);
    }
    entry.mesh.id = id;
    entry.mesh.subMeshes.push_back(SubMesh{"hair_cards", 0, static_cast<uint32_t>(entry.mesh.indices.size())});
    entry.mesh.computeNormals();
    entry.mesh.computeBounds();
    bindMeshToHumanoidRig(entry.mesh, rig, entry.skinInfluences);
    return entry;
}

inline AppearanceAssetEntry makeTrousersAsset(const std::string& id,
                                              const std::string& name,
                                              ColorRgb color,
                                              const StandardHumanoidRig& rig) {
    AppearanceAssetEntry entry;
    entry.assetId = id;
    entry.slot = OutfitSlot::Bottom;
    entry.socket = SocketId::Torso;
    entry.displayName = name;
    entry.seamClearanceMm = 5.0f;
    entry.coveredBodyRegions = kRegionPelvis | kRegionThighs | kRegionShins;
    entry.material = makeClothPreset(id + "_mat", color, 0.82f);

    const float h = rig.profile.heightScale;
    const float sh = rig.profile.shoulderScale;
    detail::appendBox(entry.mesh, -0.10f * sh, 0.46f * h, 0.0f, 0.078f, 0.42f * h, 0.078f);
    detail::appendBox(entry.mesh,  0.10f * sh, 0.46f * h, 0.0f, 0.078f, 0.42f * h, 0.078f);
    entry.mesh.id = id;
    entry.mesh.subMeshes.push_back(SubMesh{"bottom", 0, static_cast<uint32_t>(entry.mesh.indices.size())});
    entry.mesh.computeNormals();
    entry.mesh.computeBounds();
    bindMeshToHumanoidRig(entry.mesh, rig, entry.skinInfluences);
    return entry;
}

inline AppearanceAssetEntry makeShoesAsset(const std::string& id,
                                           const std::string& name,
                                           ColorRgb color,
                                           const StandardHumanoidRig& rig) {
    AppearanceAssetEntry entry;
    entry.assetId = id;
    entry.slot = OutfitSlot::Shoes;
    entry.socket = SocketId::Feet;
    entry.displayName = name;
    entry.seamClearanceMm = 4.0f;
    entry.coveredBodyRegions = kRegionFeet;
    entry.material = makeClothPreset(id + "_mat", color, 0.55f);

    const float sh = rig.profile.shoulderScale;
    detail::appendBox(entry.mesh, -0.10f * sh, 0.045f, 0.04f, 0.068f, 0.045f, 0.11f);
    detail::appendBox(entry.mesh,  0.10f * sh, 0.045f, 0.04f, 0.068f, 0.045f, 0.11f);
    entry.mesh.id = id;
    entry.mesh.subMeshes.push_back(SubMesh{"shoes", 0, static_cast<uint32_t>(entry.mesh.indices.size())});
    entry.mesh.computeNormals();
    entry.mesh.computeBounds();
    bindMeshToHumanoidRig(entry.mesh, rig, entry.skinInfluences);
    return entry;
}

struct OutfitStats {
    size_t pieceCount = 0;
    size_t materialCount = 0;
    size_t triangleCount = 0;
    size_t memoryBytes = 0;
    size_t drawCalls = 0;
    uint32_t hiddenBodyRegionsMask = kRegionNone;
    bool clippingRiskDetected = false;
};

class AppearanceAssetLibrary {
public:
    bool registerEntry(const AppearanceAssetEntry& entry) {
        if (entry.assetId.empty() || entry.sourceLicense.empty()) return false;
        for (const auto& e : entries_) {
            if (e.assetId == entry.assetId) return false;
        }
        entries_.push_back(entry);
        return true;
    }

    const AppearanceAssetEntry* find(const std::string& assetId) const {
        for (const auto& e : entries_) {
            if (e.assetId == assetId) return &e;
        }
        return nullptr;
    }

    size_t count() const { return entries_.size(); }

    OutfitStats evaluateOutfit(const AppearanceProfile& profile,
                               const SkeletonProfile& bodyShape) const {
        OutfitStats stats;
        const OutfitSlot slots[] = {
            OutfitSlot::Hair, OutfitSlot::Top, OutfitSlot::Bottom, OutfitSlot::Shoes, OutfitSlot::Accessory
        };
        for (OutfitSlot slot : slots) {
            const EquippedItem* eq = profile.get(slot);
            if (!eq) continue;
            const AppearanceAssetEntry* asset = find(eq->assetId);
            if (!asset) continue;
            stats.pieceCount++;
            stats.materialCount++;
            stats.triangleCount += asset->mesh.triangleCount();
            stats.memoryBytes += asset->memoryBytes();
            stats.drawCalls += asset->drawCallEstimate();
            stats.hiddenBodyRegionsMask |= asset->coveredBodyRegions;
            if (!asset->compatibility.supports(bodyShape) || asset->seamClearanceMm < 2.0f) {
                stats.clippingRiskDetected = true;
            }
        }
        return stats;
    }

private:
    std::vector<AppearanceAssetEntry> entries_;
};

} // namespace rakan::character
