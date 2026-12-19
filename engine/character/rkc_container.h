#pragma once

#include "character_contracts.h"
#include "geometry_core.h"
#include "sha256.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <sstream>
#include <string>
#include <vector>

namespace rakan::character {

inline constexpr uint32_t kRkcCurrentEngineMajor = 20;
inline constexpr uint32_t kCompactMeshMagic = 0x4D434B52u; // "RKCM"

struct RkcManifest {
    uint32_t schemaVersion = kCharacterSchemaVersion;
    uint32_t minEngineMajor = kRkcCurrentEngineMajor;
    uint32_t maxEngineMajor = kRkcCurrentEngineMajor;
    std::string characterId;
    std::string displayName;
    std::string integrityHash;
    std::vector<std::string> assetHashes;

    bool validate(std::string* outError = nullptr) const {
        if (characterId.empty() || displayName.empty()) {
            if (outError) *outError = "rkc_missing_identity";
            return false;
        }
        if (integrityHash.empty()) {
            if (outError) *outError = "rkc_missing_integrity_hash";
            return false;
        }
        if (schemaVersion == 0 || schemaVersion > kCharacterSchemaVersion) {
            if (outError) *outError = "rkc_unsupported_schema";
            return false;
        }
        if (minEngineMajor > maxEngineMajor) {
            if (outError) *outError = "rkc_invalid_engine_range";
            return false;
        }
        return true;
    }

    bool isEngineCompatible(uint32_t engineMajor = kRkcCurrentEngineMajor) const {
        return engineMajor >= minEngineMajor && engineMajor <= maxEngineMajor;
    }
};

inline bool migrateRkcManifest(RkcManifest& m) {
    if (m.schemaVersion == 0) {
        m.schemaVersion = kCharacterSchemaVersion;
        if (m.minEngineMajor == 0) m.minEngineMajor = kRkcCurrentEngineMajor;
        if (m.maxEngineMajor == 0) m.maxEngineMajor = kRkcCurrentEngineMajor;
        return true;
    }
    return m.schemaVersion == kCharacterSchemaVersion;
}

/**
 * Deterministic SHA-256 integrity hash over RKC manifest fields.
 * Function name kept compatible with existing character_engine_suite_test.cpp.
 */
inline std::string computeSimpleIntegrityHash(const RkcManifest& m) {
    Sha256 sha;
    sha.update(std::to_string(m.schemaVersion)); sha.update("|");
    sha.update(std::to_string(m.minEngineMajor)); sha.update("|");
    sha.update(std::to_string(m.maxEngineMajor)); sha.update("|");
    sha.update(m.characterId); sha.update("|");
    sha.update(m.displayName); sha.update("|");
    for (const auto& ah : m.assetHashes) {
        sha.update(ah);
        sha.update(",");
    }
    return sha.digestHex();
}

inline bool verifyRkcIntegrity(const RkcManifest& m) {
    return !m.integrityHash.empty() && m.integrityHash == computeSimpleIntegrityHash(m);
}

inline std::string serializeRkcManifestText(const RkcManifest& m) {
    std::ostringstream oss;
    oss << "schema=" << m.schemaVersion << "\n";
    oss << "engine_min=" << m.minEngineMajor << "\n";
    oss << "engine_max=" << m.maxEngineMajor << "\n";
    oss << "id=" << m.characterId << "\n";
    oss << "name=" << m.displayName << "\n";
    oss << "hash=" << m.integrityHash << "\n";
    for (const auto& ah : m.assetHashes) {
        oss << "asset=" << ah << "\n";
    }
    return oss.str();
}

inline bool deserializeRkcManifestText(const std::string& text, RkcManifest& out) {
    out = RkcManifest{};
    out.schemaVersion = 0;
    std::istringstream iss(text);
    std::string line;
    while (std::getline(iss, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        const size_t eq = line.find('=');
        if (eq == std::string::npos) continue;
        const std::string key = line.substr(0, eq);
        const std::string val = line.substr(eq + 1);
        if (key == "schema") out.schemaVersion = static_cast<uint32_t>(std::strtoul(val.c_str(), nullptr, 10));
        else if (key == "engine_min") out.minEngineMajor = static_cast<uint32_t>(std::strtoul(val.c_str(), nullptr, 10));
        else if (key == "engine_max") out.maxEngineMajor = static_cast<uint32_t>(std::strtoul(val.c_str(), nullptr, 10));
        else if (key == "id") out.characterId = val;
        else if (key == "name") out.displayName = val;
        else if (key == "hash") out.integrityHash = val;
        else if (key == "asset") out.assetHashes.push_back(val);
    }
    return !out.characterId.empty() && !out.displayName.empty();
}

/**
 * Compact quantized mesh codec (16-bit positions in AABB + int8 normals + uint16 UVs).
 * Cuts vertex payload from 32 B/vertex to 14 B/vertex (~56% reduction) with sub-mm precision.
 */
inline void encodeCompactMesh(const CharacterMesh& mesh, std::vector<uint8_t>& outBytes) {
    outBytes.clear();
    CharacterMesh copy = mesh;
    copy.computeBounds();
    auto pushU32 = [&](uint32_t v) {
        const uint8_t* p = reinterpret_cast<const uint8_t*>(&v);
        outBytes.insert(outBytes.end(), p, p + 4);
    };
    auto pushU16 = [&](uint16_t v) {
        const uint8_t* p = reinterpret_cast<const uint8_t*>(&v);
        outBytes.insert(outBytes.end(), p, p + 2);
    };
    auto pushF32 = [&](float v) {
        const uint8_t* p = reinterpret_cast<const uint8_t*>(&v);
        outBytes.insert(outBytes.end(), p, p + 4);
    };

    pushU32(kCompactMeshMagic);
    pushU32(static_cast<uint32_t>(copy.vertices.size()));
    pushU32(static_cast<uint32_t>(copy.indices.size()));
    pushF32(copy.bounds.min.x); pushF32(copy.bounds.min.y); pushF32(copy.bounds.min.z);
    pushF32(copy.bounds.max.x); pushF32(copy.bounds.max.y); pushF32(copy.bounds.max.z);

    const float sx = std::max(1e-5f, copy.bounds.max.x - copy.bounds.min.x);
    const float sy = std::max(1e-5f, copy.bounds.max.y - copy.bounds.min.y);
    const float sz = std::max(1e-5f, copy.bounds.max.z - copy.bounds.min.z);

    for (const auto& v : copy.vertices) {
        pushU16(static_cast<uint16_t>(std::clamp((v.position.x - copy.bounds.min.x) / sx, 0.0f, 1.0f) * 65535.0f));
        pushU16(static_cast<uint16_t>(std::clamp((v.position.y - copy.bounds.min.y) / sy, 0.0f, 1.0f) * 65535.0f));
        pushU16(static_cast<uint16_t>(std::clamp((v.position.z - copy.bounds.min.z) / sz, 0.0f, 1.0f) * 65535.0f));
        outBytes.push_back(static_cast<uint8_t>(static_cast<int8_t>(std::clamp(v.normal.x, -1.0f, 1.0f) * 127.0f)));
        outBytes.push_back(static_cast<uint8_t>(static_cast<int8_t>(std::clamp(v.normal.y, -1.0f, 1.0f) * 127.0f)));
        outBytes.push_back(static_cast<uint8_t>(static_cast<int8_t>(std::clamp(v.normal.z, -1.0f, 1.0f) * 127.0f)));
        outBytes.push_back(0u); // pad for 2-byte alignment
        pushU16(static_cast<uint16_t>(std::clamp(v.uv.u, 0.0f, 1.0f) * 65535.0f));
        pushU16(static_cast<uint16_t>(std::clamp(v.uv.v, 0.0f, 1.0f) * 65535.0f));
    }
    const bool useU16 = copy.vertices.size() <= 65535u;
    outBytes.push_back(useU16 ? 1u : 0u);
    for (uint32_t idx : copy.indices) {
        if (useU16) pushU16(static_cast<uint16_t>(idx));
        else pushU32(idx);
    }
}

inline bool decodeCompactMesh(const std::vector<uint8_t>& bytes, CharacterMesh& outMesh) {
    if (bytes.size() < 36) return false;
    size_t off = 0;
    auto readU32 = [&]() {
        uint32_t v = 0; std::memcpy(&v, bytes.data() + off, 4); off += 4; return v;
    };
    auto readU16 = [&]() {
        uint16_t v = 0; std::memcpy(&v, bytes.data() + off, 2); off += 2; return v;
    };
    auto readF32 = [&]() {
        float v = 0.0f; std::memcpy(&v, bytes.data() + off, 4); off += 4; return v;
    };

    if (readU32() != kCompactMeshMagic) return false;
    const uint32_t vCount = readU32();
    const uint32_t iCount = readU32();
    const float minX = readF32(), minY = readF32(), minZ = readF32();
    const float maxX = readF32(), maxY = readF32(), maxZ = readF32();
    if (vCount == 0 || iCount == 0 || (iCount % 3) != 0) return false;
    const size_t vertBytes = static_cast<size_t>(vCount) * 14u;
    if (off + vertBytes + 1 > bytes.size()) return false;

    const float sx = maxX - minX, sy = maxY - minY, sz = maxZ - minZ;
    outMesh = CharacterMesh{};
    outMesh.vertices.reserve(vCount);
    for (uint32_t i = 0; i < vCount; ++i) {
        const float px = minX + (static_cast<float>(readU16()) / 65535.0f) * sx;
        const float py = minY + (static_cast<float>(readU16()) / 65535.0f) * sy;
        const float pz = minZ + (static_cast<float>(readU16()) / 65535.0f) * sz;
        float nx = static_cast<float>(static_cast<int8_t>(bytes[off++])) / 127.0f;
        float ny = static_cast<float>(static_cast<int8_t>(bytes[off++])) / 127.0f;
        float nz = static_cast<float>(static_cast<int8_t>(bytes[off++])) / 127.0f;
        off++; // pad
        const float nlen = std::sqrt(nx * nx + ny * ny + nz * nz);
        if (nlen > 1e-5f) { nx /= nlen; ny /= nlen; nz /= nlen; } else { nx = 0; ny = 1; nz = 0; }
        const float u = static_cast<float>(readU16()) / 65535.0f;
        const float v = static_cast<float>(readU16()) / 65535.0f;
        outMesh.vertices.push_back(Vertex{{px, py, pz}, {nx, ny, nz}, {u, v}});
    }
    const bool useU16 = (bytes[off++] == 1u);
    const size_t idxBytes = static_cast<size_t>(iCount) * (useU16 ? 2u : 4u);
    if (off + idxBytes > bytes.size()) return false;
    outMesh.indices.reserve(iCount);
    for (uint32_t i = 0; i < iCount; ++i) {
        const uint32_t idx = useU16 ? static_cast<uint32_t>(readU16()) : readU32();
        if (idx >= vCount) return false;
        outMesh.indices.push_back(idx);
    }
    outMesh.computeBounds();
    return true;
}

/**
 * Content-addressed RKC library store on disk:
 * - blobs/<sha256>.bin (deduplicated across all characters)
 * - manifests/<characterId>.rkc (atomic temp + backup + rename save & rollback)
 */
class RkcLibraryStore {
public:
    explicit RkcLibraryStore(std::filesystem::path rootDir) : root_(std::move(rootDir)) {
        std::error_code ec;
        std::filesystem::create_directories(root_ / "blobs", ec);
        std::filesystem::create_directories(root_ / "manifests", ec);
    }

    std::string putBlob(const std::vector<uint8_t>& bytes, bool* outWasDeduplicated = nullptr) {
        const std::string hash = Sha256::hashBytes(bytes.data(), bytes.size());
        const auto target = root_ / "blobs" / (hash + ".bin");
        std::error_code ec;
        if (std::filesystem::exists(target, ec)) {
            if (outWasDeduplicated) *outWasDeduplicated = true;
            return hash;
        }
        if (outWasDeduplicated) *outWasDeduplicated = false;
        if (!atomicWriteFile(target, bytes.data(), bytes.size())) return {};
        return hash;
    }

    bool getBlob(const std::string& hash, std::vector<uint8_t>& outBytes) const {
        const auto target = root_ / "blobs" / (hash + ".bin");
        if (!readAllBytes(target, outBytes)) return false;
        return Sha256::hashBytes(outBytes.data(), outBytes.size()) == hash;
    }

    bool saveManifestAtomic(RkcManifest m) {
        m.integrityHash = computeSimpleIntegrityHash(m);
        if (!m.validate()) return false;
        const std::string text = serializeRkcManifestText(m);
        const auto target = root_ / "manifests" / (m.characterId + ".rkc");
        return atomicWriteFile(target, reinterpret_cast<const uint8_t*>(text.data()), text.size());
    }

    bool loadManifestWithRollback(const std::string& characterId,
                                  RkcManifest& out,
                                  bool* outRecoveredFromBackup = nullptr) const {
        if (outRecoveredFromBackup) *outRecoveredFromBackup = false;
        const auto target = root_ / "manifests" / (characterId + ".rkc");
        const auto backup = root_ / "manifests" / (characterId + ".rkc.bak");

        auto tryLoad = [&](const std::filesystem::path& p) -> bool {
            std::vector<uint8_t> buf;
            if (!readAllBytes(p, buf)) return false;
            std::string text(reinterpret_cast<const char*>(buf.data()), buf.size());
            RkcManifest candidate;
            if (!deserializeRkcManifestText(text, candidate)) return false;
            if (candidate.schemaVersion == 0) {
                migrateRkcManifest(candidate);
                candidate.integrityHash = computeSimpleIntegrityHash(candidate);
            }
            if (!candidate.validate() || !verifyRkcIntegrity(candidate)) return false;
            out = candidate;
            return true;
        };

        if (tryLoad(target)) return true;
        if (tryLoad(backup)) {
            if (outRecoveredFromBackup) *outRecoveredFromBackup = true;
            return true;
        }
        return false;
    }

    size_t blobCount() const {
        std::error_code ec;
        size_t c = 0;
        for (const auto& entry : std::filesystem::directory_iterator(root_ / "blobs", ec)) {
            if (entry.is_regular_file()) ++c;
        }
        return c;
    }

    std::filesystem::path manifestPath(const std::string& characterId) const {
        return root_ / "manifests" / (characterId + ".rkc");
    }

private:
    static bool readAllBytes(const std::filesystem::path& path, std::vector<uint8_t>& out) {
        std::FILE* f = std::fopen(path.string().c_str(), "rb");
        if (!f) return false;
        std::fseek(f, 0, SEEK_END);
        const long sz = std::ftell(f);
        if (sz < 0) { std::fclose(f); return false; }
        std::fseek(f, 0, SEEK_SET);
        out.resize(static_cast<size_t>(sz));
        const size_t n = sz > 0 ? std::fread(out.data(), 1, out.size(), f) : 0;
        std::fclose(f);
        return n == out.size();
    }

    static bool atomicWriteFile(const std::filesystem::path& target, const uint8_t* data, size_t size) {
        const auto tmp = std::filesystem::path(target.string() + ".tmp");
        const auto bak = std::filesystem::path(target.string() + ".bak");
        std::FILE* f = std::fopen(tmp.string().c_str(), "wb");
        if (!f) return false;
        const size_t written = size > 0 ? std::fwrite(data, 1, size, f) : 0;
        std::fflush(f);
        std::fclose(f);
        if (written != size) {
            std::error_code ec;
            std::filesystem::remove(tmp, ec);
            return false;
        }
        std::error_code ec;
        if (std::filesystem::exists(target, ec)) {
            std::filesystem::copy_file(target, bak, std::filesystem::copy_options::overwrite_existing, ec);
        }
        std::filesystem::rename(tmp, target, ec);
        if (ec) {
            std::filesystem::remove(tmp, ec);
            return false;
        }
        return true;
    }

    std::filesystem::path root_;
};

} // namespace rakan::character
