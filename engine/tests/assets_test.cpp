#include "../assets/asset_registry.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::AssetRegistry reg;

    // Reject empty id or path
    assert(!reg.register_asset({"", rakan::AssetType::ModelGlb, "a.glb", "CC0", "abc", 1, 100}));
    assert(!reg.register_asset({"hero", rakan::AssetType::ModelGlb, "", "CC0", "abc", 1, 100}));

    // Register valid asset
    assert(reg.register_asset({"hero_01", rakan::AssetType::ModelGlb, "assets/hero.glb", "internal", "deadbeef", 1, 4096}));
    assert(reg.count() == 1);

    // Reject duplicate ID
    assert(!reg.register_asset({"hero_01", rakan::AssetType::Texture, "assets/other.png", "CC0", "1234", 1, 1024}));

    const auto* found = reg.find("hero_01");
    assert(found != nullptr);
    assert(found->type == rakan::AssetType::ModelGlb);
    assert(found->size_bytes == 4096);

    assert(reg.remove("hero_01"));
    assert(reg.find("hero_01") == nullptr);
    assert(reg.count() == 0);

    std::cout << "ASSETS_TESTS_PASSED\n";
    return 0;
}
