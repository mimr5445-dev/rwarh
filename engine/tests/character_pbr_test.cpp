#include "../character/pbr_material.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    using namespace rakan;
    using namespace rakan::character;

    // 1. Skin / Eye / Hair / Cloth presets validate cleanly
    PbrMaterialParams skin = makeSkinPreset("skin_warm_01");
    PbrMaterialParams eye = makeEyePreset("eye_brown_01");
    PbrMaterialParams hair = makeHairPreset("hair_dark_01");
    PbrMaterialParams cloth = makeClothPreset("cloth_jacket_01");
    std::string err;
    assert(skin.validate(&err));
    assert(eye.validate(&err));
    assert(hair.validate(&err));
    assert(cloth.validate(&err));

    // Invalid parameter rejected
    PbrMaterialParams bad = skin;
    bad.base.roughness = 2.0f;
    assert(!bad.validate(&err));
    assert(err == "material_param_out_of_range");

    // 2. KTX2 / ASTC / ETC2 capability fallback chain
    DeviceTextureCaps noKtx2{true, false, false};
    auto d1 = selectTextureFormat(TextureFormat::KTX2_BasisU, noKtx2, false);
    assert(d1.usedFallback && d1.chosen == TextureFormat::ETC2_RGB8);

    DeviceTextureCaps legacyGpu{false, false, false};
    auto d2 = selectTextureFormat(TextureFormat::ASTC_4x4, legacyGpu, false);
    assert(d2.usedFallback && d2.chosen == TextureFormat::RGBA8);

    DeviceTextureCaps modernGpu{true, true, true};
    auto d3 = selectTextureFormat(TextureFormat::KTX2_BasisU, modernGpu, false);
    assert(!d3.usedFallback && d3.chosen == TextureFormat::ASTC_4x4);

    // 3. VRAM budgets across Eco / Balanced / High / Ultra
    const size_t vramEco = skin.estimateVramBytes(QualityTier::Eco, modernGpu);
    const size_t vramBal = skin.estimateVramBytes(QualityTier::Balanced, modernGpu);
    const size_t vramHigh = skin.estimateVramBytes(QualityTier::High, modernGpu);
    const size_t vramUltra = skin.estimateVramBytes(QualityTier::Ultra, modernGpu);
    assert(vramEco > 0 && vramEco < vramBal);
    assert(vramBal < vramHigh);
    assert(vramHigh <= vramUltra);
    assert(vramEco <= getMaterialTierBudget(QualityTier::Eco).vramBudgetBytes);
    assert(vramBal <= getMaterialTierBudget(QualityTier::Balanced).vramBudgetBytes);
    assert(vramHigh <= getMaterialTierBudget(QualityTier::High).vramBudgetBytes);

    // 4. Lighting sanity & subsurface warmth at grazing terminator (High vs Eco)
    ColorRgb termHigh = evaluateSkinLightingCpu(skin, 0.0f, 0.0f, 1.0f, 0.99f, 0.1f, 0.0f, 0.0f, 0.0f, 1.0f, QualityTier::High);
    ColorRgb termEco = evaluateSkinLightingCpu(skin, 0.0f, 0.0f, 1.0f, 0.99f, 0.1f, 0.0f, 0.0f, 0.0f, 1.0f, QualityTier::Eco);
    assert(std::isfinite(termHigh.r) && termHigh.r >= 0.0f && termHigh.r <= 1.0f);
    assert(termHigh.r > termEco.r); // Subsurface scatter warms red channel at terminator

    // 5. Shaders present ES 3.0 skinning & PBR uniforms
    assert(kCharacterPbrVertexShaderES300.find("#version 300 es") != std::string_view::npos);
    assert(kCharacterPbrVertexShaderES300.find("uJointMatrices[64]") != std::string_view::npos);
    assert(kCharacterPbrFragmentShaderES300.find("uSubsurface") != std::string_view::npos);

    std::cout << "CHARACTER_PBR_TESTS_PASSED (vram Eco=" << vramEco
              << "B Bal=" << vramBal << "B High=" << vramHigh << "B)\n";
    return 0;
}
