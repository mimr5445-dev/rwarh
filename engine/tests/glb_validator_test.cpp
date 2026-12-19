#include "../assets/glb_validator.h"

#include <cassert>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <vector>

static void push_u32(std::vector<uint8_t>& buf, uint32_t v) {
    const uint8_t* p = reinterpret_cast<const uint8_t*>(&v);
    buf.insert(buf.end(), p, p + 4);
}

int main() {
    // 1. Reject truncated data
    assert(rakan::GlbValidator::validate(nullptr, 0).error == rakan::GlbError::TooSmall);

    // 2. Reject bad magic
    std::vector<uint8_t> bad(20, 0);
    assert(rakan::GlbValidator::validate(bad.data(), bad.size()).error == rakan::GlbError::BadMagic);

    // 3. Valid minimal GLB v2 with JSON + empty BIN chunk
    std::vector<uint8_t> ok;
    const char* json = "{}  ";  // 4-byte aligned
    push_u32(ok, rakan::GlbValidator::kGlbMagic);
    push_u32(ok, 2u);
    push_u32(ok, 12u + 8u + 4u + 8u);
    push_u32(ok, 4u);
    push_u32(ok, rakan::GlbValidator::kChunkJson);
    ok.insert(ok.end(), json, json + 4);
    push_u32(ok, 0u);
    push_u32(ok, rakan::GlbValidator::kChunkBin);

    const auto info = rakan::GlbValidator::validate(ok.data(), ok.size());
    assert(info.error == rakan::GlbError::Ok);
    assert(info.version == 2u);
    assert(info.json_chunk_length == 4u);
    assert(info.has_bin_chunk);

    // 4. Reject version != 2
    uint32_t v1 = 1u;
    std::memcpy(ok.data() + 4, &v1, 4);
    assert(rakan::GlbValidator::validate(ok.data(), ok.size()).error ==
           rakan::GlbError::UnsupportedVersion);

    std::cout << "GLB_VALIDATOR_TESTS_PASSED\n";
    return 0;
}
