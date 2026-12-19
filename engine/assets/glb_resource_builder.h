#pragma once

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan {

enum class ResourceError : uint8_t {
    Ok = 0,
    InvalidTopology = 1,
    IndexOutOfRange = 2,
    TextureTooLarge = 3,
    BudgetExceeded = 4,
    NotFound = 5,
};

struct GlbMaterialDesc {
    float base_color[4] = {1.0f, 1.0f, 1.0f, 1.0f};
    float metallic = 0.0f;
    float roughness = 1.0f;
    uint32_t base_color_texture_id = 0; // 0 = none
};

struct GlbTextureDesc {
    uint32_t width = 0;
    uint32_t height = 0;
    uint32_t bytes_per_pixel = 4; // RGBA8
    size_t byte_size() const { return static_cast<size_t>(width) * static_cast<size_t>(height) * bytes_per_pixel; }
};

struct GlbMeshResource {
    std::string id;
    uint32_t vertex_count = 0;
    std::vector<uint32_t> indices;
    bool has_normals = false;
    bool has_uv0 = false;
    GlbMaterialDesc material;
    size_t gpu_bytes = 0;
    uint64_t last_used_tick = 0;
};

struct GlbAssetMetadata {
    std::string uri;
    std::string sha256;
    uint32_t importer_version = 1;
    std::string license;
};

/**
 * Pure C++20 GLB -> GPU resource descriptor builder with strict bounds,
 * texture dimension caps, memory budget, and LRU eviction for onTrimMemory.
 */
class GlbResourceBuilder {
public:
    static constexpr uint32_t kMaxTextureDim = 4096u;
    static constexpr size_t kDefaultBudgetBytes = 64u * 1024u * 1024u;

    explicit GlbResourceBuilder(size_t budget_bytes = kDefaultBudgetBytes)
        : budget_bytes_(budget_bytes) {}

    ResourceError validate_mesh_indices(uint32_t vertex_count, const std::vector<uint32_t>& indices) const {
        if (indices.empty() || (indices.size() % 3u) != 0u) {
            return ResourceError::InvalidTopology;
        }
        for (uint32_t idx : indices) {
            if (idx >= vertex_count) {
                return ResourceError::IndexOutOfRange;
            }
        }
        return ResourceError::Ok;
    }

    ResourceError validate_texture(const GlbTextureDesc& tex) const {
        if (tex.width == 0 || tex.height == 0 ||
            tex.width > kMaxTextureDim || tex.height > kMaxTextureDim) {
            return ResourceError::TextureTooLarge;
        }
        return ResourceError::Ok;
    }

    ResourceError register_mesh(GlbMeshResource mesh) {
        if (const auto err = validate_mesh_indices(mesh.vertex_count, mesh.indices); err != ResourceError::Ok) {
            return err;
        }
        if (mesh.gpu_bytes == 0) {
            const size_t stride = 12u + (mesh.has_normals ? 12u : 0u) + (mesh.has_uv0 ? 8u : 0u);
            mesh.gpu_bytes = static_cast<size_t>(mesh.vertex_count) * stride + mesh.indices.size() * sizeof(uint32_t);
        }
        if (mesh.gpu_bytes > budget_bytes_) {
            return ResourceError::BudgetExceeded;
        }
        while (used_bytes_ + mesh.gpu_bytes > budget_bytes_ && !meshes_.empty()) {
            evict_lru();
        }
        mesh.last_used_tick = ++tick_;
        used_bytes_ += mesh.gpu_bytes;
        meshes_.push_back(std::move(mesh));
        return ResourceError::Ok;
    }

    bool unload(const std::string& id) {
        auto it = std::find_if(meshes_.begin(), meshes_.end(),
                               [&](const GlbMeshResource& m) { return m.id == id; });
        if (it == meshes_.end()) return false;
        used_bytes_ -= it->gpu_bytes;
        meshes_.erase(it);
        return true;
    }

    size_t trim_memory(size_t target_bytes) {
        size_t evicted = 0;
        while (used_bytes_ > target_bytes && !meshes_.empty()) {
            evict_lru();
            ++evicted;
        }
        return evicted;
    }

    size_t used_bytes() const { return used_bytes_; }
    size_t count() const { return meshes_.size(); }

private:
    void evict_lru() {
        auto it = std::min_element(meshes_.begin(), meshes_.end(),
                                   [](const GlbMeshResource& a, const GlbMeshResource& b) {
                                       return a.last_used_tick < b.last_used_tick;
                                   });
        if (it != meshes_.end()) {
            used_bytes_ -= it->gpu_bytes;
            meshes_.erase(it);
        }
    }

    size_t budget_bytes_;
    size_t used_bytes_ = 0;
    uint64_t tick_ = 0;
    std::vector<GlbMeshResource> meshes_;
};

}  // namespace rakan
