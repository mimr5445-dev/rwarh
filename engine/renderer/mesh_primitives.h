#pragma once

#include <array>
#include <cstdint>

namespace rakan {

struct VertexPN {
    float px, py, pz;
    float nx, ny, nz;
};

/**
 * Procedural unit cube (24 vertices with face normals, 36 triangle indices).
 */
inline constexpr std::array<VertexPN, 24> kUnitCubeVertices = {{
    // +Z front
    {-0.5f, -0.5f,  0.5f,  0,  0,  1}, { 0.5f, -0.5f,  0.5f,  0,  0,  1},
    { 0.5f,  0.5f,  0.5f,  0,  0,  1}, {-0.5f,  0.5f,  0.5f,  0,  0,  1},
    // -Z back
    { 0.5f, -0.5f, -0.5f,  0,  0, -1}, {-0.5f, -0.5f, -0.5f,  0,  0, -1},
    {-0.5f,  0.5f, -0.5f,  0,  0, -1}, { 0.5f,  0.5f, -0.5f,  0,  0, -1},
    // +X right
    { 0.5f, -0.5f,  0.5f,  1,  0,  0}, { 0.5f, -0.5f, -0.5f,  1,  0,  0},
    { 0.5f,  0.5f, -0.5f,  1,  0,  0}, { 0.5f,  0.5f,  0.5f,  1,  0,  0},
    // -X left
    {-0.5f, -0.5f, -0.5f, -1,  0,  0}, {-0.5f, -0.5f,  0.5f, -1,  0,  0},
    {-0.5f,  0.5f,  0.5f, -1,  0,  0}, {-0.5f,  0.5f, -0.5f, -1,  0,  0},
    // +Y top
    {-0.5f,  0.5f,  0.5f,  0,  1,  0}, { 0.5f,  0.5f,  0.5f,  0,  1,  0},
    { 0.5f,  0.5f, -0.5f,  0,  1,  0}, {-0.5f,  0.5f, -0.5f,  0,  1,  0},
    // -Y bottom
    {-0.5f, -0.5f, -0.5f,  0, -1,  0}, { 0.5f, -0.5f, -0.5f,  0, -1,  0},
    { 0.5f, -0.5f,  0.5f,  0, -1,  0}, {-0.5f, -0.5f,  0.5f,  0, -1,  0},
}};

inline constexpr std::array<uint16_t, 36> kUnitCubeIndices = {{
     0,  1,  2,  2,  3,  0,
     4,  5,  6,  6,  7,  4,
     8,  9, 10, 10, 11,  8,
    12, 13, 14, 14, 15, 12,
    16, 17, 18, 18, 19, 16,
    20, 21, 22, 22, 23, 20,
}};

}  // namespace rakan
