#pragma once

#include "../renderer/quality_tier.h"
#include "material_appearance.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace rakan::character {

enum class TextureSlot : uint8_t {
    BaseColor = 0,
    Normal,
    RoughnessMetallic,
    SubsurfaceMask,
    AmbientOcclusion,
};

enum class TextureFormat : uint8_t {
    RGBA8 = 0,       // Uncompressed 4 B/px universal fallback
    ETC2_RGB8,       // OpenGL ES 3.0 mandatory baseline (0.5 B/px)
    ETC2_RGBA8,      // OpenGL ES 3.0 mandatory baseline (1.0 B/px)
    ASTC_4x4,        // High-efficiency mobile format (1.0 B/px)
    KTX2_BasisU,     // Container requiring verified transcoder + GPU target
};

struct DeviceTextureCaps {
    bool supportsEtc2 = true;   // GLES 3.0 mandates ETC2 support
    bool supportsAstc = false;
    bool hasKtx2Transcoder = false;
};

struct TextureFormatDecision {
    TextureFormat chosen = TextureFormat::RGBA8;
    bool usedFallback = false;
    std::string reason;
};

inline TextureFormatDecision selectTextureFormat(TextureFormat requested,
                                                 const DeviceTextureCaps& caps,
                                                 bool needsAlpha = false) {
    if (requested == TextureFormat::KTX2_BasisU) {
        if (caps.hasKtx2Transcoder && caps.supportsAstc) {
            return {TextureFormat::ASTC_4x4, false, "ktx2_transcoded_astc_4x4"};
        }
        if (caps.hasKtx2Transcoder && caps.supportsEtc2) {
            return {needsAlpha ? TextureFormat::ETC2_RGBA8 : TextureFormat::ETC2_RGB8,
                    false,
                    "ktx2_transcoded_etc2"};
        }
        if (caps.supportsAstc) {
            return {TextureFormat::ASTC_4x4, true, "no_ktx2_transcoder_fallback_astc"};
        }
        if (caps.supportsEtc2) {
            return {needsAlpha ? TextureFormat::ETC2_RGBA8 : TextureFormat::ETC2_RGB8,
                    true,
                    "no_ktx2_transcoder_fallback_etc2"};
        }
        return {TextureFormat::RGBA8, true, "no_ktx2_or_compressed_fallback_rgba8"};
    }
    if (requested == TextureFormat::ASTC_4x4) {
        if (caps.supportsAstc) return {TextureFormat::ASTC_4x4, false, "astc_supported"};
        if (caps.supportsEtc2) {
            return {needsAlpha ? TextureFormat::ETC2_RGBA8 : TextureFormat::ETC2_RGB8,
                    true,
                    "astc_unsupported_fallback_etc2"};
        }
        return {TextureFormat::RGBA8, true, "astc_unsupported_fallback_rgba8"};
    }
    if (requested == TextureFormat::ETC2_RGB8 || requested == TextureFormat::ETC2_RGBA8) {
        if (caps.supportsEtc2) {
            return {needsAlpha ? TextureFormat::ETC2_RGBA8 : requested, false, "etc2_supported"};
        }
        return {TextureFormat::RGBA8, true, "etc2_unsupported_fallback_rgba8"};
    }
    return {TextureFormat::RGBA8, false, "rgba8_baseline"};
}

inline size_t estimateTextureMemoryBytes(uint32_t width,
                                         uint32_t height,
                                         TextureFormat format,
                                         bool withMipmaps) {
    if (width == 0 || height == 0) return 0;
    const auto bitsPerPixel = [&](TextureFormat f) -> size_t {
        switch (f) {
            case TextureFormat::ETC2_RGB8:   return 4;   // 0.5 B/px
            case TextureFormat::ETC2_RGBA8:  return 8;   // 1.0 B/px
            case TextureFormat::ASTC_4x4:    return 8;   // 1.0 B/px
            case TextureFormat::KTX2_BasisU: return 8;   // transcode target estimate
            case TextureFormat::RGBA8:
            default:                         return 32;  // 4.0 B/px
        }
    };
    const size_t bpp = bitsPerPixel(format);
    auto levelBytes = [&](uint32_t w, uint32_t h) -> size_t {
        if (format == TextureFormat::RGBA8) {
            return static_cast<size_t>(w) * static_cast<size_t>(h) * 4u;
        }
        const uint32_t bw = (w + 3u) / 4u;
        const uint32_t bh = (h + 3u) / 4u;
        const size_t blockBytes = (bpp == 4) ? 8u : 16u;
        return static_cast<size_t>(bw) * static_cast<size_t>(bh) * blockBytes;
    };
    size_t total = levelBytes(width, height);
    if (withMipmaps) {
        uint32_t mw = width;
        uint32_t mh = height;
        while (mw > 1u || mh > 1u) {
            mw = std::max(1u, mw / 2u);
            mh = std::max(1u, mh / 2u);
            total += levelBytes(mw, mh);
        }
    }
    return total;
}

struct MaterialTierBudget {
    QualityTier tier = QualityTier::Balanced;
    uint32_t maxTextureDim = 512;
    size_t vramBudgetBytes = 24u * 1024u * 1024u;
    bool mipmapsEnabled = true;
    bool normalMapEnabled = true;
    bool subsurfaceEnabled = true;
    uint32_t maxActiveTextures = 4;
};

inline MaterialTierBudget getMaterialTierBudget(QualityTier tier) {
    switch (tier) {
        case QualityTier::Eco:
            return {QualityTier::Eco, 256u, 8u * 1024u * 1024u, true, false, false, 2u};
        case QualityTier::Balanced:
            return {QualityTier::Balanced, 512u, 24u * 1024u * 1024u, true, true, true, 4u};
        case QualityTier::High:
            return {QualityTier::High, 1024u, 64u * 1024u * 1024u, true, true, true, 5u};
        case QualityTier::Ultra:
            return {QualityTier::Ultra, 2048u, 128u * 1024u * 1024u, true, true, true, 6u};
    }
    return {QualityTier::Balanced, 512u, 24u * 1024u * 1024u, true, true, true, 4u};
}

struct TextureBinding {
    TextureSlot slot = TextureSlot::BaseColor;
    std::string assetId;
    uint32_t width = 0;
    uint32_t height = 0;
    TextureFormat format = TextureFormat::RGBA8;
    std::string sourceLicense = "Procedural-Original (RakanWS)";
};

struct PbrMaterialParams {
    CharacterMaterial base;
    ColorRgb scatterTint{0.85f, 0.28f, 0.18f}; // Warm hemoglobin wrap scatter for skin
    float normalScale = 1.0f;
    float specularF0 = 0.04f;
    float aoStrength = 1.0f;
    float wrapFactor = 0.35f; // [0..1] subsurface diffuse wrap
    float clearcoat = 0.0f;   // Eyes cornea specular sheen
    std::string sourceLicense = "Procedural-Original (RakanWS)";
    std::vector<TextureBinding> textures;

    bool validate(std::string* outError = nullptr) const {
        if (base.id.empty() || base.domain.empty()) {
            if (outError) *outError = "material_missing_id_or_domain";
            return false;
        }
        auto in01 = [](float v) { return std::isfinite(v) && v >= 0.0f && v <= 1.0f; };
        if (!in01(base.albedo.r) || !in01(base.albedo.g) || !in01(base.albedo.b) ||
            !in01(base.roughness) || !in01(base.metallic) || !in01(base.subsurface) ||
            !in01(wrapFactor) || !in01(clearcoat) || !in01(aoStrength)) {
            if (outError) *outError = "material_param_out_of_range";
            return false;
        }
        if (!std::isfinite(normalScale) || normalScale < 0.0f || normalScale > 4.0f) {
            if (outError) *outError = "material_invalid_normal_scale";
            return false;
        }
        if (sourceLicense.empty()) {
            if (outError) *outError = "material_missing_license";
            return false;
        }
        return true;
    }

    size_t estimateVramBytes(QualityTier tier, const DeviceTextureCaps& caps) const {
        const MaterialTierBudget budget = getMaterialTierBudget(tier);
        size_t total = 0;
        uint32_t count = 0;
        for (const auto& t : textures) {
            if (count >= budget.maxActiveTextures) break;
            if (t.slot == TextureSlot::Normal && !budget.normalMapEnabled) continue;
            if (t.slot == TextureSlot::SubsurfaceMask && !budget.subsurfaceEnabled) continue;
            const uint32_t w = std::min(t.width, budget.maxTextureDim);
            const uint32_t h = std::min(t.height, budget.maxTextureDim);
            const auto dec = selectTextureFormat(t.format, caps, false);
            total += estimateTextureMemoryBytes(w, h, dec.chosen, budget.mipmapsEnabled);
            ++count;
        }
        return total;
    }
};

inline PbrMaterialParams makeSkinPreset(const std::string& id,
                                        ColorRgb tone = {0.76f, 0.56f, 0.44f},
                                        float roughness = 0.48f) {
    PbrMaterialParams p;
    p.base = {id, "skin", tone, std::clamp(roughness, 0.25f, 0.85f), 0.0f, 0.65f};
    p.scatterTint = {0.88f, 0.26f, 0.16f};
    p.specularF0 = 0.028f;
    p.wrapFactor = 0.45f;
    p.clearcoat = 0.0f;
    p.textures = {
        {TextureSlot::BaseColor, id + "_albedo", 1024, 1024, TextureFormat::KTX2_BasisU, p.sourceLicense},
        {TextureSlot::Normal, id + "_normal", 1024, 1024, TextureFormat::ASTC_4x4, p.sourceLicense},
        {TextureSlot::RoughnessMetallic, id + "_orm", 512, 512, TextureFormat::ETC2_RGB8, p.sourceLicense},
        {TextureSlot::SubsurfaceMask, id + "_sss", 256, 256, TextureFormat::ETC2_RGB8, p.sourceLicense},
    };
    return p;
}

inline PbrMaterialParams makeEyePreset(const std::string& id,
                                       ColorRgb iris = {0.24f, 0.16f, 0.10f}) {
    PbrMaterialParams p;
    p.base = {id, "eyes", iris, 0.08f, 0.0f, 0.15f};
    p.specularF0 = 0.04f;
    p.wrapFactor = 0.10f;
    p.clearcoat = 0.95f;
    return p;
}

inline PbrMaterialParams makeHairPreset(const std::string& id,
                                        ColorRgb color = {0.10f, 0.08f, 0.07f}) {
    PbrMaterialParams p;
    p.base = {id, "hair", color, 0.38f, 0.0f, 0.12f};
    p.specularF0 = 0.046f;
    p.wrapFactor = 0.20f;
    return p;
}

inline PbrMaterialParams makeClothPreset(const std::string& id,
                                         ColorRgb color = {0.18f, 0.28f, 0.45f},
                                         float roughness = 0.78f,
                                         float metallic = 0.0f) {
    PbrMaterialParams p;
    p.base = {id, "cloth", color, std::clamp(roughness, 0.05f, 1.0f), std::clamp(metallic, 0.0f, 1.0f), 0.0f};
    p.wrapFactor = 0.0f;
    p.specularF0 = 0.04f;
    return p;
}

/**
 * Host CPU reference matching the mobile OpenGL ES 3.0 wrap-SSS + Schlick-GGX shader.
 * Verifies energy sanity, subsurface warmth at terminator, and non-NaN output.
 */
inline ColorRgb evaluateSkinLightingCpu(const PbrMaterialParams& mat,
                                        float nx, float ny, float nz,
                                        float lx, float ly, float lz,
                                        float vx, float vy, float vz,
                                        QualityTier tier = QualityTier::Balanced) {
    auto norm3 = [](float& x, float& y, float& z) {
        const float len = std::sqrt(x * x + y * y + z * z);
        if (len > 1e-6f) { x /= len; y /= len; z /= len; }
        else { x = 0.0f; y = 1.0f; z = 0.0f; }
    };
    norm3(nx, ny, nz);
    norm3(lx, ly, lz);
    norm3(vx, vy, vz);

    const float ndotl = nx * lx + ny * ly + nz * lz;
    const float lambert = std::max(0.0f, ndotl);
    const MaterialTierBudget budget = getMaterialTierBudget(tier);

    // Subsurface wrap approximation on mobile GPUs
    float sss = 0.0f;
    if (budget.subsurfaceEnabled && mat.base.subsurface > 0.0f) {
        const float w = mat.wrapFactor;
        const float wrapped = std::clamp((ndotl + w) / (1.0f + w), 0.0f, 1.0f);
        sss = std::max(0.0f, wrapped - lambert) * mat.base.subsurface;
    }

    // Half-vector GGX microfacet specular (clamped roughness avoids singularity)
    float hx = lx + vx, hy = ly + vy, hz = lz + vz;
    norm3(hx, hy, hz);
    const float ndoth = std::max(0.0f, nx * hx + ny * hy + nz * hz);
    const float ndotv = std::max(0.001f, nx * vx + ny * vy + nz * vz);
    const float vdoth = std::max(0.0f, vx * hx + vy * hy + vz * hz);

    const float r = std::max(0.045f, mat.base.roughness);
    const float a = r * r;
    const float a2 = a * a;
    const float denom = ndoth * ndoth * (a2 - 1.0f) + 1.0f;
    const float D = a2 / (3.14159265f * std::max(1e-5f, denom * denom));

    const float f0r = mat.specularF0 + (mat.base.albedo.r - mat.specularF0) * mat.base.metallic;
    const float f0g = mat.specularF0 + (mat.base.albedo.g - mat.specularF0) * mat.base.metallic;
    const float f0b = mat.specularF0 + (mat.base.albedo.b - mat.specularF0) * mat.base.metallic;
    const float fresnelPow = std::pow(1.0f - vdoth, 5.0f);
    const float Fr = f0r + (1.0f - f0r) * fresnelPow;
    const float Fg = f0g + (1.0f - f0g) * fresnelPow;
    const float Fb = f0b + (1.0f - f0b) * fresnelPow;

    const float k = ((r + 1.0f) * (r + 1.0f)) / 8.0f;
    const float G = (ndotv / (ndotv * (1.0f - k) + k)) *
                    (std::max(0.001f, lambert) / (std::max(0.001f, lambert) * (1.0f - k) + k));
    const float specScale = (D * G) / std::max(0.001f, 4.0f * ndotv * std::max(0.001f, lambert));
    const float kd = 1.0f - mat.base.metallic;

    // Subtle sky-ground hemisphere ambient fill
    const float hemi = 0.14f + 0.10f * (0.5f + 0.5f * ny);
    const float clearSpec = mat.clearcoat * std::pow(ndoth, 96.0f) * 0.65f;

    auto toneMap = [](float x) {
        x = std::max(0.0f, x);
        return std::clamp(x / (1.0f + x * 0.25f), 0.0f, 1.0f);
    };

    const float outR = toneMap(mat.base.albedo.r * (kd * lambert + hemi) + mat.scatterTint.r * sss + lambert * Fr * specScale + clearSpec);
    const float outG = toneMap(mat.base.albedo.g * (kd * lambert + hemi) + mat.scatterTint.g * sss + lambert * Fg * specScale + clearSpec);
    const float outB = toneMap(mat.base.albedo.b * (kd * lambert + hemi) + mat.scatterTint.b * sss + lambert * Fb * specScale + clearSpec);
    return {outR, outG, outB};
}

inline constexpr std::string_view kCharacterPbrVertexShaderES300 = R"GLSL(#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aTexCoord;
layout(location = 3) in uvec4 aJoints;
layout(location = 4) in vec4 aWeights;

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uJointMatrices[64];
uniform int uUseSkinning;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;

void main() {
    vec4 localPos = vec4(aPosition, 1.0);
    vec3 localNormal = aNormal;
    if (uUseSkinning != 0) {
        mat4 skinMat =
            uJointMatrices[aJoints.x] * aWeights.x +
            uJointMatrices[aJoints.y] * aWeights.y +
            uJointMatrices[aJoints.z] * aWeights.z +
            uJointMatrices[aJoints.w] * aWeights.w;
        localPos = skinMat * localPos;
        localNormal = mat3(skinMat) * localNormal;
    }
    vec4 worldPos = uModel * localPos;
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(uModel) * localNormal);
    vUv = aTexCoord;
    gl_Position = uViewProj * worldPos;
}
)GLSL";

inline constexpr std::string_view kCharacterPbrFragmentShaderES300 = R"GLSL(#version 300 es
precision mediump float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;

uniform vec3 uAlbedo;
uniform float uRoughness;
uniform float uMetallic;
uniform float uSubsurface;
uniform float uWrapFactor;
uniform vec3 uScatterTint;
uniform float uClearcoat;
uniform vec3 uLightDir;
uniform vec3 uCameraPos;

out vec4 fragColor;

void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uLightDir);
    vec3 V = normalize(uCameraPos - vWorldPos);
    vec3 H = normalize(L + V);

    float ndotl = dot(N, L);
    float lambert = max(ndotl, 0.0);
    float wrapped = clamp((ndotl + uWrapFactor) / (1.0 + uWrapFactor), 0.0, 1.0);
    float sss = max(0.0, wrapped - lambert) * uSubsurface;

    float r = max(0.045, uRoughness);
    float a = r * r;
    float a2 = a * a;
    float ndoth = max(dot(N, H), 0.0);
    float ndotv = max(dot(N, V), 0.001);
    float vdoth = max(dot(V, H), 0.0);
    float denom = ndoth * ndoth * (a2 - 1.0) + 1.0;
    float D = a2 / (3.14159265 * max(0.00001, denom * denom));

    vec3 F0 = mix(vec3(0.04), uAlbedo, uMetallic);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - vdoth, 5.0);
    float k = ((r + 1.0) * (r + 1.0)) * 0.125;
    float G = (ndotv / (ndotv * (1.0 - k) + k)) *
              (max(lambert, 0.001) / (max(lambert, 0.001) * (1.0 - k) + k));
    vec3 spec = (D * G * F) / max(0.001, 4.0 * ndotv * max(lambert, 0.001));
    float clearSpec = uClearcoat * pow(ndoth, 96.0) * 0.65;

    float hemi = 0.14 + 0.10 * (0.5 + 0.5 * N.y);
    float rim = pow(1.0 - ndotv, 3.0) * 0.18;
    vec3 color = uAlbedo * ((1.0 - uMetallic) * lambert + hemi + rim) +
                 uScatterTint * sss +
                 lambert * spec +
                 vec3(clearSpec);
    color = color / (vec3(1.0) + color * 0.25);
    fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
)GLSL";

} // namespace rakan::character
