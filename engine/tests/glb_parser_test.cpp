#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <limits>
#include <vector>

#include "../assets/glb_parser.h"

static void append_u32(std::vector<uint8_t>& out, uint32_t v) {
    const size_t pos = out.size();
    out.resize(pos + 4);
    std::memcpy(out.data() + pos, &v, 4);
}

static std::vector<uint8_t> make_glb(const std::string& json, const std::vector<uint8_t>& bin) {
    std::vector<uint8_t> buf;
    const uint32_t total = static_cast<uint32_t>(12 + 8 + json.size() + (bin.empty() ? 0 : 8 + bin.size()));
    append_u32(buf, rakan::GlbValidator::kGlbMagic);
    append_u32(buf, 2u);
    append_u32(buf, total);
    append_u32(buf, static_cast<uint32_t>(json.size()));
    append_u32(buf, rakan::GlbValidator::kChunkJson);
    buf.insert(buf.end(), json.begin(), json.end());
    if (!bin.empty()) {
        append_u32(buf, static_cast<uint32_t>(bin.size()));
        append_u32(buf, rakan::GlbValidator::kChunkBin);
        buf.insert(buf.end(), bin.begin(), bin.end());
    }
    return buf;
}

int main() {
    // 1. Valid GLB chunk extraction with 4-byte alignment
    const float verts[3] = {1.0f, 2.0f, 3.0f};
    std::vector<uint8_t> bin(12);
    std::memcpy(bin.data(), verts, sizeof(verts));
    const auto glb = make_glb("{\"asset\":{\"version\":\"2.0\"}} ", bin); // 28 bytes (aligned)

    std::string_view json_view;
    const uint8_t* bin_ptr = nullptr;
    size_t bin_size = 0;
    rakan::GlbImportReport report;
    assert(rakan::GlbParser::extract_chunks(glb.data(), glb.size(), json_view, bin_ptr, bin_size, report));
    assert(report.ok());
    assert(json_view.size() == 28);
    assert(bin_size == 12);

    // 2. Unaligned JSON chunk rejected
    const auto unaligned = make_glb("{\"a\":1}", {});
    assert(!rakan::GlbParser::extract_chunks(unaligned.data(), unaligned.size(), json_view, bin_ptr, bin_size, report));
    assert(report.error == rakan::GlbParseError::UnalignedChunk);

    // 3. Valid structure & float VEC3 accessor
    std::vector<rakan::GlbBuffer> buffers = {{12u, false}};
    std::vector<rakan::GlbBufferView> views = {{0u, 0u, 12u, 0u}};
    std::vector<rakan::GlbAccessor> accessors = {{0u, 0u, 5126u, 1u, "VEC3", false}};
    std::vector<rakan::GlbNode> nodes = {{{1u}}, {{}}};
    report = rakan::GlbParser::validate_structure(buffers, views, accessors, nodes, {}, bin_ptr, bin_size);
    assert(report.ok());

    // 4. Unsupported extension rejected
    report = rakan::GlbParser::validate_structure(buffers, views, accessors, nodes, {"KHR_draco_mesh_compression"}, bin_ptr, bin_size);
    assert(report.error == rakan::GlbParseError::UnsupportedExtension);

    // 5. Sparse accessor rejected
    auto sparse_acc = accessors;
    sparse_acc[0].is_sparse = true;
    report = rakan::GlbParser::validate_structure(buffers, views, sparse_acc, nodes, {}, bin_ptr, bin_size);
    assert(report.error == rakan::GlbParseError::SparseUnsupported);

    // 6. Accessor overflow rejected
    auto oob_acc = accessors;
    oob_acc[0].count = 2u;
    report = rakan::GlbParser::validate_structure(buffers, views, oob_acc, nodes, {}, bin_ptr, bin_size);
    assert(report.error == rakan::GlbParseError::AccessorOverflow);

    // 7. NaN float rejected
    std::vector<uint8_t> nan_bin(12);
    const float nan_verts[3] = {1.0f, std::numeric_limits<float>::quiet_NaN(), 3.0f};
    std::memcpy(nan_bin.data(), nan_verts, sizeof(nan_verts));
    report = rakan::GlbParser::validate_structure(buffers, views, accessors, nodes, {}, nan_bin.data(), nan_bin.size());
    assert(report.error == rakan::GlbParseError::NonFiniteFloat);

    // 8. Node cycle rejected
    std::vector<rakan::GlbNode> cyclic_nodes = {{{1u}}, {{0u}}};
    report = rakan::GlbParser::validate_structure(buffers, views, accessors, cyclic_nodes, {}, bin_ptr, bin_size);
    assert(report.error == rakan::GlbParseError::NodeCycleDetected);

    // 9. Out-of-range node child rejected
    std::vector<rakan::GlbNode> bad_nodes = {{{5u}}};
    report = rakan::GlbParser::validate_structure(buffers, views, accessors, bad_nodes, {}, bin_ptr, bin_size);
    assert(report.error == rakan::GlbParseError::InvalidNodeIndex);

    std::printf("GLB_PARSER_TESTS_PASSED\n");
    return 0;
}
