#pragma once

#include "character/character_contracts.h"

#include <cstdint>
#include <sstream>
#include <string>
#include <vector>

namespace rakan::character {

struct RkcManifest {
    uint32_t schemaVersion = kCharacterSchemaVersion;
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
        return true;
    }
};

inline bool migrateRkcManifest(RkcManifest& m) {
    if (m.schemaVersion == 0) {
        m.schemaVersion = kCharacterSchemaVersion;
        return true;
    }
    return m.schemaVersion == kCharacterSchemaVersion;
}

inline std::string computeSimpleIntegrityHash(const RkcManifest& m) {
    uint64_t h = 14695981039346656037ULL; // FNV-1a 64-bit
    auto mix = [&](const std::string& s) {
        for (unsigned char c : s) {
            h ^= c;
            h *= 1099511628211ULL;
        }
    };
    mix(m.characterId);
    mix(m.displayName);
    for (const auto& ah : m.assetHashes) mix(ah);
    std::ostringstream oss;
    oss << std::hex << h;
    return oss.str();
}

inline bool verifyRkcIntegrity(const RkcManifest& m) {
    return !m.integrityHash.empty() && m.integrityHash == computeSimpleIntegrityHash(m);
}

} // namespace rakan::character
