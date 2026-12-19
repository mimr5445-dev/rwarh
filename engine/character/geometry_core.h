#pragma once

#include <cmath>
#include <cstdint>
#include <limits>
#include <string>
#include <vector>

namespace rakan::character {

struct Vec3 {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

struct Vec2 {
    float u = 0.0f;
    float v = 0.0f;
};

struct Vertex {
    Vec3 position;
    Vec3 normal;
    Vec2 uv;
};

struct SubMesh {
    std::string name; // "body", "head", "limbs"
    uint32_t indexOffset = 0;
    uint32_t indexCount = 0;
};

struct Aabb {
    Vec3 min{ std::numeric_limits<float>::max(), std::numeric_limits<float>::max(), std::numeric_limits<float>::max() };
    Vec3 max{ -std::numeric_limits<float>::max(), -std::numeric_limits<float>::max(), -std::numeric_limits<float>::max() };

    bool isValid() const {
        return min.x <= max.x && min.y <= max.y && min.z <= max.z;
    }
};

struct MeshValidationReport {
    bool valid = true;
    uint32_t invalidIndexCount = 0;
    uint32_t nonFiniteVertexCount = 0;
    uint32_t nonUnitNormalCount = 0;
    uint32_t degenerateTriCount = 0;
    std::string reason;
};

struct CharacterMesh {
    std::string id;
    std::string sourceLicense = "Procedural-Original (RakanWS)";
    std::vector<Vertex> vertices;
    std::vector<uint32_t> indices;
    std::vector<SubMesh> subMeshes;
    Aabb bounds;

    size_t triangleCount() const { return indices.size() / 3; }

    size_t memoryBytes() const {
        return vertices.size() * sizeof(Vertex) + indices.size() * sizeof(uint32_t);
    }

    void computeBounds() {
        bounds = Aabb{};
        for (const auto& v : vertices) {
            if (v.position.x < bounds.min.x) bounds.min.x = v.position.x;
            if (v.position.y < bounds.min.y) bounds.min.y = v.position.y;
            if (v.position.z < bounds.min.z) bounds.min.z = v.position.z;
            if (v.position.x > bounds.max.x) bounds.max.x = v.position.x;
            if (v.position.y > bounds.max.y) bounds.max.y = v.position.y;
            if (v.position.z > bounds.max.z) bounds.max.z = v.position.z;
        }
    }

    void computeNormals() {
        for (auto& v : vertices) {
            v.normal = Vec3{0.0f, 0.0f, 0.0f};
        }
        for (size_t i = 0; i + 2 < indices.size(); i += 3) {
            uint32_t i0 = indices[i];
            uint32_t i1 = indices[i + 1];
            uint32_t i2 = indices[i + 2];
            if (i0 >= vertices.size() || i1 >= vertices.size() || i2 >= vertices.size()) continue;
            const Vec3& p0 = vertices[i0].position;
            const Vec3& p1 = vertices[i1].position;
            const Vec3& p2 = vertices[i2].position;
            Vec3 e1{ p1.x - p0.x, p1.y - p0.y, p1.z - p0.z };
            Vec3 e2{ p2.x - p0.x, p2.y - p0.y, p2.z - p0.z };
            Vec3 n{
                e1.y * e2.z - e1.z * e2.y,
                e1.z * e2.x - e1.x * e2.z,
                e1.x * e2.y - e1.y * e2.x
            };
            for (uint32_t idx : {i0, i1, i2}) {
                vertices[idx].normal.x += n.x;
                vertices[idx].normal.y += n.y;
                vertices[idx].normal.z += n.z;
            }
        }
        for (auto& v : vertices) {
            float len = std::sqrt(v.normal.x * v.normal.x + v.normal.y * v.normal.y + v.normal.z * v.normal.z);
            if (len > 1e-6f) {
                v.normal.x /= len;
                v.normal.y /= len;
                v.normal.z /= len;
            } else {
                v.normal = Vec3{0.0f, 1.0f, 0.0f};
            }
        }
    }

    MeshValidationReport validate() const {
        MeshValidationReport r;
        if (vertices.empty() || indices.empty() || (indices.size() % 3) != 0) {
            r.valid = false;
            r.reason = "empty_or_non_triangle_mesh";
            return r;
        }
        for (const auto& v : vertices) {
            if (!std::isfinite(v.position.x) || !std::isfinite(v.position.y) || !std::isfinite(v.position.z) ||
                !std::isfinite(v.normal.x) || !std::isfinite(v.normal.y) || !std::isfinite(v.normal.z)) {
                r.nonFiniteVertexCount++;
            }
            float nlen = std::sqrt(v.normal.x * v.normal.x + v.normal.y * v.normal.y + v.normal.z * v.normal.z);
            if (std::fabs(nlen - 1.0f) > 1e-2f) {
                r.nonUnitNormalCount++;
            }
        }
        for (size_t i = 0; i + 2 < indices.size(); i += 3) {
            uint32_t i0 = indices[i], i1 = indices[i + 1], i2 = indices[i + 2];
            if (i0 >= vertices.size() || i1 >= vertices.size() || i2 >= vertices.size()) {
                r.invalidIndexCount++;
                continue;
            }
            if (i0 == i1 || i1 == i2 || i2 == i0) {
                r.degenerateTriCount++;
            }
        }
        if (r.invalidIndexCount > 0 || r.nonFiniteVertexCount > 0 || r.nonUnitNormalCount > 0 || r.degenerateTriCount > 0) {
            r.valid = false;
            r.reason = "mesh_integrity_check_failed";
        }
        return r;
    }
};

namespace detail {
inline void appendBox(CharacterMesh& mesh, float cx, float cy, float cz, float hx, float hy, float hz) {
    const uint32_t base = static_cast<uint32_t>(mesh.vertices.size());
    const float sx[8] = {-hx,  hx,  hx, -hx, -hx,  hx,  hx, -hx};
    const float sy[8] = {-hy, -hy,  hy,  hy, -hy, -hy,  hy,  hy};
    const float sz[8] = { hz,  hz,  hz,  hz, -hz, -hz, -hz, -hz};
    const float us[8] = {0.f, 1.f, 1.f, 0.f, 0.f, 1.f, 1.f, 0.f};
    const float vs[8] = {0.f, 0.f, 1.f, 1.f, 0.f, 0.f, 1.f, 1.f};
    for (int i = 0; i < 8; ++i) {
        mesh.vertices.push_back(Vertex{Vec3{cx + sx[i], cy + sy[i], cz + sz[i]}, Vec3{0, 1, 0}, Vec2{us[i], vs[i]}});
    }
    const uint32_t tris[36] = {
        0,1,2, 0,2,3, // front
        5,4,7, 5,7,6, // back
        4,0,3, 4,3,7, // left
        1,5,6, 1,6,2, // right
        3,2,6, 3,6,7, // top
        4,5,1, 4,1,0  // bottom
    };
    for (uint32_t t : tris) {
        mesh.indices.push_back(base + t);
    }
}
} // namespace detail

inline CharacterMesh buildBaseHumanoidMesh() {
    CharacterMesh mesh;
    mesh.id = "base_humanoid_proxy_v1";

    // SubMesh 1: body (torso)
    uint32_t bodyStart = static_cast<uint32_t>(mesh.indices.size());
    detail::appendBox(mesh, 0.0f, 1.15f, 0.0f, 0.19f, 0.28f, 0.11f);
    mesh.subMeshes.push_back(SubMesh{"body", bodyStart, static_cast<uint32_t>(mesh.indices.size()) - bodyStart});

    // SubMesh 2: head
    uint32_t headStart = static_cast<uint32_t>(mesh.indices.size());
    detail::appendBox(mesh, 0.0f, 1.58f, 0.0f, 0.10f, 0.12f, 0.10f);
    mesh.subMeshes.push_back(SubMesh{"head", headStart, static_cast<uint32_t>(mesh.indices.size()) - headStart});

    // SubMesh 3: limbs (arms + legs)
    uint32_t limbsStart = static_cast<uint32_t>(mesh.indices.size());
    detail::appendBox(mesh, -0.27f, 1.13f, 0.0f, 0.06f, 0.27f, 0.06f); // left arm
    detail::appendBox(mesh,  0.27f, 1.13f, 0.0f, 0.06f, 0.27f, 0.06f); // right arm
    detail::appendBox(mesh, -0.10f, 0.44f, 0.0f, 0.07f, 0.44f, 0.07f); // left leg
    detail::appendBox(mesh,  0.10f, 0.44f, 0.0f, 0.07f, 0.44f, 0.07f); // right leg
    mesh.subMeshes.push_back(SubMesh{"limbs", limbsStart, static_cast<uint32_t>(mesh.indices.size()) - limbsStart});

    mesh.computeNormals();
    mesh.computeBounds();
    return mesh;
}

} // namespace rakan::character
