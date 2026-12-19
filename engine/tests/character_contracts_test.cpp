#include "../character/character_contracts.h"

#include <cassert>
#include <iostream>
#include <string>

int main() {
    using namespace rakan::character;

    // 1. Schema/version validation
    CharacterDefinition def;
    std::string err;
    def.schemaVersion = 99;
    assert(!def.isValid(&err));
    assert(err == "unsupported_schema_version");

    def.schemaVersion = kCharacterSchemaVersion;
    def.id = "char_hybrid_01";
    def.displayName = "Hybrid Test";
    assert(!def.isValid(&err));
    assert(err == "missing_base_mesh_ref");

    def.baseMesh = AssetRef{"mesh_body_base", "sha256:body001", "geometry", kCharacterSchemaVersion};
    def.rig = AssetRef{"rig_humanoid_v1", "sha256:rig001", "rig", kCharacterSchemaVersion};
    assert(def.isValid(&err));

    // 2. SharedAssetLibrary deduplication
    SharedAssetLibrary lib;
    assert(lib.registerAsset(def.baseMesh));
    assert(!lib.registerAsset(def.baseMesh)); // duplicate hash rejected
    assert(lib.registerAsset(def.rig));
    assert(lib.count() == 2);
    assert(lib.findByHash("sha256:body001") != nullptr);

    // 3. CharacterInstance overrides & lifecycle
    CharacterInstance inst;
    inst.instanceId = "inst_01";
    inst.definitionId = def.id;
    assert(inst.state == LifecycleState::Unloaded);
    inst.state = LifecycleState::Ready;
    inst.setOverride("body.height", 1.78f);
    inst.setOverride("body.height", 1.82f);
    assert(inst.overrides.size() == 1);
    assert(inst.getOverride("body.height") > 1.81f && inst.getOverride("body.height") < 1.83f);

    std::cout << "CHARACTER_CONTRACTS_TESTS_PASSED\n";
    return 0;
}
