#pragma once

#include <cstdint>
#include <cstring>
#include <string>

namespace rakan {

enum class GlbError : uint8_t {
    Ok = 0,
    TooSmall = 1,
    BadMagic = 2,
    UnsupportedVersion = 3,
    LengthMismatch = 4,
    ExceedsMaxSize = 5,
    InvalidChunk = 6,
};

struct GlbInfo {
    GlbError error = GlbError::TooSmall;
    uint32_t version = 0;
    uint32_t total_length = 0;
    uint32_t json_chunk_length = 0;
    bool has_bin_chunk = false;
};

/**
 * Strict GLB (glTF 2.0 binary) header & chunk bounds validator.
 * Performs zero dynamic allocations before structural validation succeeds.
 */
class GlbValidator {
public:
    static constexpr uint32_t kGlbMagic = 0x46546C67u;     // "glTF"
    static constexpr uint32_t kChunkJson = 0x4E4F534Au;    // "JSON"
    static constexpr uint32_t kChunkBin = 0x004E4942u;     // "BIN\0"
    static constexpr size_t kMaxFileBytes = 64u * 1024u * 1024u;

    static GlbInfo validate(const uint8_t* data, size_t size) {
        GlbInfo info;
        if (!data || size < 20) {
            info.error = GlbError::TooSmall;
            return info;
        }
        if (size > kMaxFileBytes) {
            info.error = GlbError::ExceedsMaxSize;
            return info;
        }

        const uint32_t magic = read_u32(data + 0);
        const uint32_t version = read_u32(data + 4);
        const uint32_t length = read_u32(data + 8);

        if (magic != kGlbMagic) {
            info.error = GlbError::BadMagic;
            return info;
        }
        if (version != 2u) {
            info.error = GlbError::UnsupportedVersion;
            return info;
        }
        if (length != size) {
            info.error = GlbError::LengthMismatch;
            return info;
        }

        const uint32_t json_len = read_u32(data + 12);
        const uint32_t json_type = read_u32(data + 16);
        if (json_type != kChunkJson || static_cast<size_t>(json_len) > size - 20) {
            info.error = GlbError::InvalidChunk;
            return info;
        }

        info.error = GlbError::Ok;
        info.version = version;
        info.total_length = length;
        info.json_chunk_length = json_len;

        const size_t next = 20 + json_len;
        if (next < size) {
            if (size - next < 8) {
                info.error = GlbError::InvalidChunk;
                return info;
            }
            const uint32_t bin_len = read_u32(data + next);
            const uint32_t bin_type = read_u32(data + next + 4);
            if (bin_type != kChunkBin || static_cast<size_t>(bin_len) > size - (next + 8)) {
                info.error = GlbError::InvalidChunk;
                return info;
            }
            info.has_bin_chunk = true;
        }
        return info;
    }

private:
    static uint32_t read_u32(const uint8_t* p) {
        uint32_t v = 0;
        std::memcpy(&v, p, sizeof(v));
        return v;
    }
};

}  // namespace rakan
