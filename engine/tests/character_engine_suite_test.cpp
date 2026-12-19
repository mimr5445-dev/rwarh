#include "../character/character_lod.h"
#include "../character/material_appearance.h"
#include "../character/morph_rig.h"
#include "../character/rkc_container.h"

#include <cassert>
#include <iostream>
#include <string>

int main() {
    using namespace rakan::character;

    // 1. Morph targets & humanoid rig (MIM-219 - MIM-222)
    CharacterMesh mesh = buildBaseHumanoidMesh();
    const float initialY = mesh.vertices[0].position.y;
    MorphTarget tall;
    tall.name = "body.height";
    tall.deltas.push_back(MorphDelta{0, Vec3{0.0f, 0.2f, 0.0f}});
    applyMorphTargets(mesh, {tall}, {{"body.height", 1.5f}}); // clamped to 1.0
    assert(mesh.vertices[0].position.y > initialY + 0.19f && mesh.vertices[0].position.y < initialY + 0.21f);

    SkeletonRig rig = buildHumanoidRig();
    assert(rig.validateHierarchy());
    assert(rig.findBone("head") >= 0);
    assert(std::string(facialPresetKey(FacialPreset::Smile)) == "face.smile");

    // 2. Materials & Outfit slots (MIM-223 - MIM-225)
    AppearanceProfile ap;
    ap.equip(EquippedItem{OutfitSlot::Hair, "hair_short_01", {0.1f, 0.1f, 0.1f}});
    ap.equip(EquippedItem{OutfitSlot::Top, "jacket_leather_01", {0.2f, 0.3f, 0.5f}});
    ap.equip(EquippedItem{OutfitSlot::Top, "shirt_casual_02", {0.9f, 0.9f, 0.9f}});
    assert(ap.count() == 2);
    assert(ap.get(OutfitSlot::Top)->assetId == "shirt_casual_02");
    assert(ap.remove(OutfitSlot::Hair));
    assert(ap.count() == 1);

    // 3. RKC container manifest & integrity (MIM-226)
    RkcManifest m;
    m.schemaVersion = 0; // simulate legacy schema
    assert(migrateRkcManifest(m));
    assert(m.schemaVersion == kCharacterSchemaVersion);
    m.characterId = "char_01";
    m.displayName = "Rakan Hybrid";
    m.assetHashes = {"sha256:body001", "sha256:rig001"};
    m.integrityHash = computeSimpleIntegrityHash(m);
    assert(m.validate());
    assert(verifyRkcIntegrity(m));
    m.displayName = "Tampered";
    assert(!verifyRkcIntegrity(m));

    // 4. LOD & Editor Undo/Redo history (MIM-227 - MIM-228)
    assert(selectLod(2.0f, QualityPreset::Ultra) == 0);
    assert(selectLod(15.0f, QualityPreset::Eco) == 3);

    CharacterEditorHistory hist;
    hist.pushSnapshot({{"body.height", 1.0f}});
    hist.pushSnapshot({{"body.height", 1.1f}});
    assert(hist.canUndo());
    auto* prev = hist.undo();
    assert(prev && (*prev)[0].value == 1.0f);
    assert(hist.canRedo());
    auto* next = hist.redo();
    assert(next && (*next)[0].value == 1.1f);

    std::cout << "CHARACTER_ENGINE_SUITE_PASSED\n";
    return 0;
}
