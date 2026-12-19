#pragma once

#include "../assets/glb_parser.h"
#include "geometry_core.h"

#include <cstdint>
#include <cstring>
#include <sstream>
#include <string>
#include <vector>

namespace rakan::character {

/**
 * GLB 2.0 import/export interchange bridge for CharacterMesh.
 * Reuses rakan::GlbParser & rakan::GlbValidator so exported GLB files pass
 * the exact same validation gate as imported external assets.
 */
inline bool exportMeshToGlb(const CharacterMesh& mesh, std::vector<uint8_t>& outGlb) {
    if (mesh.vertices.empty() || mesh.indices.empty() || (mesh.indices.size() % 3) != 0) {
        return false;
    }
    CharacterMesh copy = mesh;
    copy.computeBounds();

    const uint32_t vCount = static_cast<uint32_t>(copy.vertices.size());
    const uint32_t iCount = static_cast<uint32_t>(copy.indices.size());

    std::vector<uint8_t> bin;
    auto appendRaw = [&](const void* ptr, size_t n) {
        const auto* b = reinterpret_cast<const uint8_t*>(ptr);
        bin.insert(bin.end(), b, b + n);
    };

    const uint32_t posOffset = 0;
    const uint32_t posLength = vCount * 12u;
    for (const auto& v : copy.vertices) {
        appendRaw(&v.position.x, 4); appendRaw(&v.position.y, 4); appendRaw(&v.position.z, 4);
    }

    const uint32_t nrmOffset = static_cast<uint32_t>(bin.size());
    const uint32_t nrmLength = vCount * 12u;
    for (const auto& v : copy.vertices) {
        appendRaw(&v.normal.x, 4); appendRaw(&v.normal.y, 4); appendRaw(&v.normal.z, 4);
    }

    const uint32_t uvOffset = static_cast<uint32_t>(bin.size());
    const uint32_t uvLength = vCount * 8u;
    for (const auto& v : copy.vertices) {
        appendRaw(&v.uv.u, 4); appendRaw(&v.uv.v, 4);
    }

    const uint32_t idxOffset = static_cast<uint32_t>(bin.size());
    const uint32_t idxLength = iCount * 4u;
    for (uint32_t idx : copy.indices) {
        appendRaw(&idx, 4);
    }
    while ((bin.size() % 4u) != 0u) bin.push_back(0u);

    std::ostringstream js;
    js << "{\"asset\":{\"version\":\"2.0\",\"generator\":\"RakanWS Character20\"},"
       << "\"buffers\":[{\"byteLength\":" << bin.size() << "}],"
       << "\"bufferViews\":["
       << "{\"buffer\":0,\"byteOffset\":" << posOffset << ",\"byteLength\":" << posLength << "},"
       << "{\"buffer\":0,\"byteOffset\":" << nrmOffset << ",\"byteLength\":" << nrmLength << "},"
       << "{\"buffer\":0,\"byteOffset\":" << uvOffset  << ",\"byteLength\":" << uvLength  << "},"
       << "{\"buffer\":0,\"byteOffset\":" << idxOffset << ",\"byteLength\":" << idxLength << "}],"
       << "\"accessors\":["
       << "{\"bufferView\":0,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC3\"},"
       << "{\"bufferView\":1,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC3\"},"
       << "{\"bufferView\":2,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC2\"},"
       << "{\"bufferView\":3,\"componentType\":5125,\"count\":" << iCount << ",\"type\":\"SCALAR\"}],"
       << "\"meshes\":[{\"name\":\"" << copy.id << "\",\"primitives\":[{\"attributes\":{\"POSITION\":0,\"NORMAL\":1,\"TEXCOORD_0\":2},\"indices\":3}]}]}";

    std::string jsonStr = js.str();
    while ((jsonStr.size() % 4u) != 0u) jsonStr.push_back(' ');

    const uint32_t jsonLen = static_cast<uint32_t>(jsonStr.size());
    const uint32_t binLen = static_cast<uint32_t>(bin.size());
    const uint32_t totalLen = 12u + 8u + jsonLen + 8u + binLen;

    outGlb.clear();
    outGlb.reserve(totalLen);
    auto pushU32 = [&](uint32_t v) {
        const auto* p = reinterpret_cast<const uint8_t*>(&v);
        outGlb.insert(outGlb.end(), p, p + 4);
    };
    pushU32(rakan::GlbValidator::kGlbMagic);
    pushU32(2u);
    pushU32(totalLen);
    pushU32(jsonLen);
    pushU32(rakan::GlbValidator::kChunkJson);
    outGlb.insert(outGlb.end(), jsonStr.begin(), jsonStr.end());
    pushU32(binLen);
    pushU32(rakan::GlbValidator::kChunkBin);
    outGlb.insert(outGlb.end(), bin.begin(), bin.end());
    return true;
}

inline bool importMeshFromGlb(const std::vector<uint8_t>& glb,
                              uint32_t vertexCount,
                              uint32_t indexCount,
                              CharacterMesh& outMesh,
                              rakan::GlbImportReport* outReport = nullptr) {
    std::string_view jsonView;
    const uint8_t* binPtr = nullptr;
    size_t binSize = 0;
    rakan::GlbImportReport rep;
    if (!rakan::GlbParser::extract_chunks(glb.data(), glb.size(), jsonView, binPtr, binSize, rep)) {
        if (outReport) *outReport = rep;
        return false;
    }
    const uint32_t posLen = vertexCount * 12u;
    const uint32_t nrmLen = vertexCount * 12u;
    const uint32_t uvLen = vertexCount * 8u;
    const uint32_t idxLen = indexCount * 4u;
    const uint32_t total = posLen + nrmLen + uvLen + idxLen;
    if (!binPtr || binSize < total) {
        rep.error = rakan::GlbParseError::MissingBinChunk;
        if (outReport) *outReport = rep;
        return false;
    }

    const std::vector<rakan::GlbBuffer> buffers = {{static_cast<uint32_t>(binSize), false}};
    const std::vector<rakan::GlbBufferView> views = {
        {0, 0, posLen, 0},
        {0, posLen, nrmLen, 0},
        {0, posLen + nrmLen, uvLen, 0},
        {0, posLen + nrmLen + uvLen, idxLen, 0},
    };
    const std::vector<rakan::GlbAccessor> accessors = {
        {0, 0, 5126, vertexCount, "VEC3", false},
        {1, 0, 5126, vertexCount, "VEC3", false},
        {2, 0, 5126, vertexCount, "VEC2", false},
        {3, 0, 5125, indexCount, "SCALAR", false},
    };
    rep = rakan::GlbParser::validate_structure(buffers, views, accessors, {}, {}, binPtr, binSize);
    if (outReport) *outReport = rep;
    if (!rep.ok()) return false;

    outMesh = CharacterMesh{};
    outMesh.vertices.resize(vertexCount);
    for (uint32_t i = 0; i < vertexCount; ++i) {
        std::memcpy(&outMesh.vertices[i].position.x, binPtr + i * 12u + 0, 4);
        std::memcpy(&outMesh.vertices[i].position.y, binPtr + i * 12u + 4, 4);
        std::memcpy(&outMesh.vertices[i].position.z, binPtr + i * 12u + 8, 4);
        std::memcpy(&outMesh.vertices[i].normal.x, binPtr + posLen + i * 12u + 0, 4);
        std::memcpy(&outMesh.vertices[i].normal.y, binPtr + posLen + i * 12u + 4, 4);
        std::memcpy(&outMesh.vertices[i].normal.z, binPtr + posLen + i * 12u + 8, 4);
        std::memcpy(&outMesh.vertices[i].uv.u, binPtr + posLen + nrmLen + i * 8u + 0, 4);
        std::memcpy(&outMesh.vertices[i].uv.v, binPtr + posLen + nrmLen + i * 8u + 4, 4);
    }
    outMesh.indices.resize(indexCount);
    for (uint32_t i = 0; i < indexCount; ++i) {
        std::memcpy(&outMesh.indices[i], binPtr + posLen + nrmLen + uvLen + i * 4u, 4);
    }
    outMesh.computeBounds();
    return outMesh.validate().valid;
}

} // namespace rakan::character
