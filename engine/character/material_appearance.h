#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

struct ColorRgb {
    float r = 1.0f;
    float g = 1.0f;
    float b = 1.0f;
};

struct CharacterMaterial {
    std::string id;
    std::string domain; // "skin" | "hair" | "cloth" | "eyes"
    ColorRgb albedo;
    float roughness = 0.55f;
    float metallic = 0.0f;
    float subsurface = 0.0f;
};

enum class OutfitSlot : uint8_t {
    Hair = 0,
    Top,
    Bottom,
    Shoes,
    Accessory
};

struct EquippedItem {
    OutfitSlot slot = OutfitSlot::Top;
    std::string assetId;
    ColorRgb primaryTint{1.0f, 1.0f, 1.0f};
};

class AppearanceProfile {
public:
    void equip(const EquippedItem& item) {
        for (auto& existing : items_) {
            if (existing.slot == item.slot) {
                existing = item;
                return;
            }
        }
        items_.push_back(item);
    }

    const EquippedItem* get(OutfitSlot slot) const {
        for (const auto& existing : items_) {
            if (existing.slot == slot) return &existing;
        }
        return nullptr;
    }

    bool remove(OutfitSlot slot) {
        for (size_t i = 0; i < items_.size(); ++i) {
            if (items_[i].slot == slot) {
                items_.erase(items_.begin() + static_cast<std::ptrdiff_t>(i));
                return true;
            }
        }
        return false;
    }

    size_t count() const { return items_.size(); }

private:
    std::vector<EquippedItem> items_;
};

} // namespace rakan::character
