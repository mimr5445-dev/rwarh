#include "../character/modular_appearance.h"

#include <cassert>
#include <iostream>

int main() {
    using namespace rakan::character;

    SkeletonProfile normalBody{};
    SkeletonProfile broadBody{1.15f, 1.22f, 1.05f, 1.05f, 1.05f};
    StandardHumanoidRig normalRig = buildStandardHumanoidRig(normalBody);
    StandardHumanoidRig broadRig = buildStandardHumanoidRig(broadBody);

    AppearanceAssetLibrary lib;
    assert(lib.registerEntry(makeHairCardsAsset("hair_short_cards", "Short Cards", {0.1f, 0.08f, 0.07f}, normalRig, 6)));
    assert(lib.registerEntry(makeHairCardsAsset("hair_med_cards", "Medium Cards", {0.25f, 0.15f, 0.08f}, normalRig, 10)));
    assert(lib.registerEntry(makeModularShirtAsset("shirt_tee", "T-Shirt", {0.2f, 0.4f, 0.7f}, normalRig, 6.0f, false)));
    assert(lib.registerEntry(makeModularShirtAsset("jacket_tactical", "Jacket", {0.18f, 0.22f, 0.20f}, broadRig, 10.0f, true)));
    assert(lib.registerEntry(makeTrousersAsset("pants_cargo", "Cargo Pants", {0.15f, 0.16f, 0.19f}, normalRig)));
    assert(lib.registerEntry(makeShoesAsset("boots_01", "Boots", {0.09f, 0.08f, 0.08f}, normalRig)));
    assert(lib.count() == 6);

    // Every generated asset mesh passes integrity validation & Hair Cards flag set
    assert(lib.find("hair_short_cards")->isHairCards);
    assert(lib.find("hair_short_cards")->mesh.validate().valid);
    assert(lib.find("jacket_tactical")->mesh.validate().valid);
    assert(lib.find("pants_cargo")->mesh.validate().valid);
    assert(lib.find("boots_01")->mesh.validate().valid);

    // Equip outfit 1, swap outfit 2 without reloading body
    AppearanceProfile ap;
    ap.equip({OutfitSlot::Hair, "hair_short_cards", {0.1f, 0.08f, 0.07f}});
    ap.equip({OutfitSlot::Top, "shirt_tee", {0.2f, 0.4f, 0.7f}});
    ap.equip({OutfitSlot::Bottom, "pants_cargo", {0.15f, 0.16f, 0.19f}});
    ap.equip({OutfitSlot::Shoes, "boots_01", {0.09f, 0.08f, 0.08f}});

    OutfitStats s1 = lib.evaluateOutfit(ap, normalBody);
    assert(s1.pieceCount == 4);
    assert(s1.drawCalls >= 4);
    assert(!s1.clippingRiskDetected);
    assert((s1.hiddenBodyRegionsMask & kRegionTorso) != 0u);
    assert((s1.hiddenBodyRegionsMask & kRegionForearms) == 0u); // short sleeve

    ap.equip({OutfitSlot::Hair, "hair_med_cards", {0.25f, 0.15f, 0.08f}});
    ap.equip({OutfitSlot::Top, "jacket_tactical", {0.18f, 0.22f, 0.20f}});
    OutfitStats s2 = lib.evaluateOutfit(ap, broadBody);
    assert(!s2.clippingRiskDetected);
    assert((s2.hiddenBodyRegionsMask & kRegionForearms) != 0u); // long sleeve hides forearms
    assert(s2.triangleCount > s1.triangleCount);

    std::cout << "CHARACTER_MODULAR_APPEARANCE_TESTS_PASSED (pieces=" << s2.pieceCount
              << ", tris=" << s2.triangleCount << ", mem=" << s2.memoryBytes << "B)\n";
    return 0;
}
