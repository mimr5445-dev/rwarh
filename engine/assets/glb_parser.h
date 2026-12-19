#pragma once

#include <cmath>
#include <cstdint>
#include <cstring>
#include <limits>
#include <string>
#include <string_view>
#include <vector>

#include "glb_validator.h"

namespace rakan {

enum class GlbParseError : uint8_t {
    Ok = 0,
    HeaderInvalid = 1,
    UnalignedChunk = 2,
    MissingBinChunk = 3,
    InvalidBufferIndex = 4,
    BufferOverflow = 5,
    InvalidComponentType = 6,
    InvalidAccessorType = 7,
    InvalidStride = 8,
    AccessorOverflow = 9,
    SparseUnsupported = 10,
    UnsupportedExtension = 11,
    NonFiniteFloat = 12,
    InvalidNodeIndex = 13,
    NodeCycleDetected = 14,
};

struct GlbBuffer {
    uint32_t byte_length = 0;
    bool external_uri = false;
};

struct GlbBufferView {
    uint32_t buffer_index = 0;
    uint32_t byte_offset = 0;
    uint32_t byte_length = 0;
    uint32_t byte_stride = 0; // 0 = tightly packed
};

struct GlbAccessor {
    uint32_t buffer_view_index = 0;
    uint32_t byte_offset = 0;
    uint32_t component_type = 0; // glTF 5120..5126 (excluding 5124)
    uint32_t count = 0;
    std::string type; // SCALAR, VEC2, VEC3, VEC4, MAT2, MAT3, MAT4
    bool is_sparse = false;
};

struct GlbNode {
    std::vector<uint32_t> children;
};

struct GlbImportReport {
    GlbParseError error = GlbParseError::Ok;
    std::string message;
    uint32_t json_length = 0;
    uint32_t bin_length = 0;
    size_t buffer_count = 0;
    size_t buffer_view_count = 0;
    size_t accessor_count = 0;
    size_t node_count = 0;

    bool ok() const { return error == GlbParseError::Ok; }
};

/**
 * Safe GLB chunk extractor and glTF 2.0 structural/accessor validator.
 * Zero external JSON dependencies; safe under -fno-exceptions.
 */
class GlbParser {
public:
    static constexpr size_t component_byte_size(uint32_t component_type) {
        switch (component_type) {
            case 5120: // BYTE
            case 5121: // UNSIGNED_BYTE
                return 1;
            case 5122: // SHORT
            case 5123: // UNSIGNED_SHORT
                return 2;
            case 5125: // UNSIGNED_INT
            case 5126: // FLOAT
                return 4;
            default:
                return 0;
        }
    }

    static constexpr size_t type_component_count(std::string_view type) {
        if (type == "SCALAR") return 1;
        if (type == "VEC2") return 2;
        if (type == "VEC3") return 3;
        if (type == "VEC4") return 4;
        if (type == "MAT2") return 4;
        if (type == "MAT3") return 9;
        if (type == "MAT4") return 16;
        return 0;
    }

    static bool extract_chunks(const uint8_t* data, size_t size,
                               std::string_view& out_json,
                               const uint8_t*& out_bin,
                               size_t& out_bin_size,
                               GlbImportReport& report) {
        const GlbInfo info = GlbValidator::validate(data, size);
        if (info.error != GlbError::Ok) {
            report.error = GlbParseError::HeaderInvalid;
            report.message = "GLB header/chunk validation failed";
            return false;
        }
        if ((info.json_chunk_length % 4u) != 0u) {
            report.error = GlbParseError::UnalignedChunk;
            report.message = "JSON chunk length is not 4-byte aligned";
            return false;
        }

        out_json = std::string_view(reinterpret_cast<const char*>(data + 20), info.json_chunk_length);
        report.json_length = info.json_chunk_length;
        out_bin = nullptr;
        out_bin_size = 0;

        if (info.has_bin_chunk) {
            const size_t next = 20u + info.json_chunk_length;
            uint32_t bin_len = 0;
            std::memcpy(&bin_len, data + next, sizeof(bin_len));
            if ((bin_len % 4u) != 0u) {
                report.error = GlbParseError::UnalignedChunk;
                report.message = "BIN chunk length is not 4-byte aligned";
                return false;
            }
            out_bin = data + next + 8;
            out_bin_size = bin_len;
            report.bin_length = bin_len;
        }

        report.error = GlbParseError::Ok;
        report.message = "ok";
        return true;
    }

    static GlbImportReport validate_structure(const std::vector<GlbBuffer>& buffers,
                                              const std::vector<GlbBufferView>& views,
                                              const std::vector<GlbAccessor>& accessors,
                                              const std::vector<GlbNode>& nodes,
                                              const std::vector<std::string>& required_extensions,
                                              const uint8_t* bin_data,
                                              size_t bin_size) {
        GlbImportReport report;
        report.bin_length = static_cast<uint32_t>(bin_size);
        report.buffer_count = buffers.size();
        report.buffer_view_count = views.size();
        report.accessor_count = accessors.size();
        report.node_count = nodes.size();

        for (const auto& ext : required_extensions) {
            report.error = GlbParseError::UnsupportedExtension;
            report.message = "Unsupported required extension: " + ext;
            return report;
        }

        for (size_t i = 0; i < views.size(); ++i) {
            const auto& v = views[i];
            if (v.buffer_index >= buffers.size()) {
                report.error = GlbParseError::InvalidBufferIndex;
                report.message = "bufferView references out-of-range buffer";
                return report;
            }
            const auto& buf = buffers[v.buffer_index];
            if (v.byte_offset > buf.byte_length || v.byte_length > buf.byte_length - v.byte_offset) {
                report.error = GlbParseError::BufferOverflow;
                report.message = "bufferView exceeds buffer bounds";
                return report;
            }
            if (!buf.external_uri && bin_data != nullptr &&
                (v.byte_offset > bin_size || v.byte_length > bin_size - v.byte_offset)) {
                report.error = GlbParseError::BufferOverflow;
                report.message = "bufferView exceeds GLB BIN chunk bounds";
                return report;
            }
            if (v.byte_stride != 0u && (v.byte_stride < 4u || v.byte_stride > 252u || (v.byte_stride % 4u) != 0u)) {
                report.error = GlbParseError::InvalidStride;
                report.message = "bufferView byteStride must be 0 or multiple of 4 in [4, 252]";
                return report;
            }
        }

        for (size_t i = 0; i < accessors.size(); ++i) {
            const auto& a = accessors[i];
            if (a.is_sparse) {
                report.error = GlbParseError::SparseUnsupported;
                report.message = "Sparse accessors are not supported in v1";
                return report;
            }
            if (a.buffer_view_index >= views.size()) {
                report.error = GlbParseError::InvalidBufferIndex;
                report.message = "accessor references out-of-range bufferView";
                return report;
            }
            const size_t comp_size = component_byte_size(a.component_type);
            if (comp_size == 0) {
                report.error = GlbParseError::InvalidComponentType;
                report.message = "accessor has unsupported componentType";
                return report;
            }
            const size_t comp_count = type_component_count(a.type);
            if (comp_count == 0) {
                report.error = GlbParseError::InvalidAccessorType;
                report.message = "accessor has unsupported type";
                return report;
            }

            const size_t elem_size = comp_size * comp_count;
            const auto& v = views[a.buffer_view_index];
            const size_t stride = (v.byte_stride != 0u) ? static_cast<size_t>(v.byte_stride) : elem_size;
            if (stride < elem_size) {
                report.error = GlbParseError::InvalidStride;
                report.message = "bufferView stride smaller than accessor element size";
                return report;
            }

            if (a.count > 0) {
                const size_t max_sz = std::numeric_limits<size_t>::max();
                if (a.count - 1 > (max_sz - elem_size) / stride) {
                    report.error = GlbParseError::AccessorOverflow;
                    report.message = "accessor byte span overflows size_t";
                    return report;
                }
                const size_t span = (static_cast<size_t>(a.count - 1) * stride) + elem_size;
                if (a.byte_offset > v.byte_length || span > v.byte_length - a.byte_offset) {
                    report.error = GlbParseError::AccessorOverflow;
                    report.message = "accessor exceeds bufferView bounds";
                    return report;
                }

                // Check NaN/Inf for float accessors backed by BIN data.
                if (a.component_type == 5126u && bin_data != nullptr) {
                    const size_t base = static_cast<size_t>(v.byte_offset) + static_cast<size_t>(a.byte_offset);
                    if (base > bin_size || span > bin_size - base) {
                        report.error = GlbParseError::MissingBinChunk;
                        report.message = "accessor exceeds BIN chunk bounds";
                        return report;
                    }
                    for (uint32_t e = 0; e < a.count; ++e) {
                        const uint8_t* ptr = bin_data + base + static_cast<size_t>(e) * stride;
                        for (size_t c = 0; c < comp_count; ++c) {
                            float val = 0.0f;
                            std::memcpy(&val, ptr + c * sizeof(float), sizeof(float));
                            if (!std::isfinite(val)) {
                                report.error = GlbParseError::NonFiniteFloat;
                                report.message = "accessor contains NaN or Inf float value";
                                return report;
                            }
                        }
                    }
                }
            }
        }

        // Validate node hierarchy (out-of-range + cycle detection via 3-color DFS).
        std::vector<uint8_t> color(nodes.size(), 0); // 0=unvisited, 1=visiting, 2=done
        for (size_t i = 0; i < nodes.size(); ++i) {
            if (color[i] == 0) {
                if (!dfs_check_nodes(i, nodes, color, report)) {
                    return report;
                }
            }
        }

        report.error = GlbParseError::Ok;
        report.message = "ok";
        return report;
    }

private:
    static bool dfs_check_nodes(size_t u,
                                const std::vector<GlbNode>& nodes,
                                std::vector<uint8_t>& color,
                                GlbImportReport& report) {
        color[u] = 1;
        for (uint32_t child : nodes[u].children) {
            if (child >= nodes.size()) {
                report.error = GlbParseError::InvalidNodeIndex;
                report.message = "node child index out of range";
                return false;
            }
            if (color[child] == 1) {
                report.error = GlbParseError::NodeCycleDetected;
                report.message = "cycle detected in node hierarchy";
                return false;
            }
            if (color[child] == 0 && !dfs_check_nodes(child, nodes, color, report)) {
                return false;
            }
        }
        color[u] = 2;
        return true;
    }
};

}  // namespace rakan
