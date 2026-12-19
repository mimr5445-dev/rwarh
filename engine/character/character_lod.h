#pragma once

#include "character/character_contracts.h"

#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

enum class QualityPreset : uint8_t {
    Eco = 0,
    Balanced,
    High,
    Ultra
};

struct LodLevel {
    uint8_t index = 0; // 0 = highest, 3 = lowest
    float maxDistanceMeters = 5.0f;
    uint32_t maxTriangles = 24000;
};

inline uint8_t selectLod(float distanceMeters, QualityPreset preset) {
    const float bias = (preset == QualityPreset::Eco) ? 0.5f :
                       (preset == QualityPreset::Balanced) ? 1.0f :
                       (preset == QualityPreset::High) ? 1.5f : 2.2f;
    const float d = distanceMeters / bias;
    if (d < 4.0f) return 0;
    if (d < 10.0f) return 1;
    if (d < 20.0f) return 2;
    return 3;
}

/**
 * Simple Undo/Redo command history for Android Character Editor (MIM-227).
 */
class CharacterEditorHistory {
public:
    void pushSnapshot(const std::vector<CharacterOverride>& overrides) {
        if (cursor_ + 1 < static_cast<int32_t>(stack_.size())) {
            stack_.resize(static_cast<size_t>(cursor_ + 1));
        }
        stack_.push_back(overrides);
        cursor_ = static_cast<int32_t>(stack_.size()) - 1;
    }

    bool canUndo() const { return cursor_ > 0; }
    bool canRedo() const { return cursor_ >= 0 && cursor_ + 1 < static_cast<int32_t>(stack_.size()); }

    const std::vector<CharacterOverride>* undo() {
        if (!canUndo()) return nullptr;
        cursor_--;
        return &stack_[static_cast<size_t>(cursor_)];
    }

    const std::vector<CharacterOverride>* redo() {
        if (!canRedo()) return nullptr;
        cursor_++;
        return &stack_[static_cast<size_t>(cursor_)];
    }

private:
    std::vector<std::vector<CharacterOverride>> stack_;
    int32_t cursor_ = -1;
};

} // namespace rakan::character
