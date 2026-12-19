#pragma once

#include "../assets/glb_parser.h"
#include "humanoid_skinning.h"
#include "motion_physics.h"

#include <array>
#include <cmath>
#include <cstdint>
#include <sstream>
#include <string>
#include <vector>

namespace rakan::character {

/**
 * Extended 36-bone hierarchical mesh-bound skeleton built on top of StandardHumanoidRig (20 bones).
 * Adds Jaw, Eyes (L/R), Fingers (Thumb/Index/Middle L/R), Toes (L/R), and Secondary Physics bones
 * (HairTailMid/Tip, DrapeLeft/Right, SkirtHem). Fits inside JointPalette::kMaxJoints (64).
 */
enum class ExtendedBoneId : uint8_t {
    // Base 20 humanoid bones (matches HumanoidBoneId 0..19 exactly)
    Root = 0, Hips, Spine, Chest, Neck, Head,
    LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand,
    RightShoulder, RightUpperArm, RightLowerArm, RightHand,
    LeftUpperLeg, LeftLowerLeg, LeftFoot,
    RightUpperLeg, RightLowerLeg, RightFoot,

    // 16 Extended anatomical & secondary-physics bones (20..35)
    Jaw = 20,
    LeftEye = 21,
    RightEye = 22,
    LeftThumb = 23,
    LeftIndex = 24,
    LeftMiddle = 25,
    RightThumb = 26,
    RightIndex = 27,
    RightMiddle = 28,
    LeftToe = 29,
    RightToe = 30,
    HairTailMid = 31,
    HairTailTip = 32,
    DrapeLeft = 33,
    DrapeRight = 34,
    SkirtHem = 35,
    Count
};

inline constexpr size_t kExtendedBoneCount = static_cast<size_t>(ExtendedBoneId::Count);
static_assert(kExtendedBoneCount == 36, "Extended rig must expose exactly 36 bones");
static_assert(kExtendedBoneCount <= rakan::JointPalette::kMaxJoints,
              "36-bone rig must fit inside GLES3 JointPalette limit (64)");

struct ExtendedBoneDef {
    ExtendedBoneId id = ExtendedBoneId::Root;
    std::string name{};
    int32_t parentIndex = -1;
    uint8_t colorGroup = 0; // 0=core/spine, 1=arms/fingers, 2=legs/toes, 3=head/face, 4=physics cloth/hair
    Vec3 restLocalPos{};
};

inline std::array<ExtendedBoneDef, kExtendedBoneCount> buildExtendedRig36(const SkeletonProfile& raw) {
    SkeletonProfile s = raw;
    s.clamp();
    const StandardHumanoidRig base = buildStandardHumanoidRig(s);
    std::array<ExtendedBoneDef, kExtendedBoneCount> defs{};

    for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
        const auto& b = base.bones[i];
        uint8_t grp = 0;
        if (i >= 6 && i <= 13) grp = 1;
        else if (i >= 14 && i <= 19) grp = 2;
        else if (i == 4 || i == 5) grp = 3;
        defs[i] = {static_cast<ExtendedBoneId>(i), b.name, b.parentIndex, grp, b.restLocalPos};
    }

    const float h = s.heightScale;
    defs[20] = {ExtendedBoneId::Jaw,         "jaw",           5, 3, { 0.000f,  0.045f * h,  0.025f}};
    defs[21] = {ExtendedBoneId::LeftEye,     "eye.L",         5, 3, {-0.036f,  0.135f * h,  0.085f}};
    defs[22] = {ExtendedBoneId::RightEye,    "eye.R",         5, 3, { 0.036f,  0.135f * h,  0.085f}};
    defs[23] = {ExtendedBoneId::LeftThumb,   "thumb.L",       9, 1, { 0.026f, -0.022f,      0.018f}};
    defs[24] = {ExtendedBoneId::LeftIndex,   "index.L",       9, 1, { 0.014f, -0.068f,      0.010f}};
    defs[25] = {ExtendedBoneId::LeftMiddle,  "middle.L",      9, 1, {-0.008f, -0.072f,      0.008f}};
    defs[26] = {ExtendedBoneId::RightThumb,  "thumb.R",      13, 1, {-0.026f, -0.022f,      0.018f}};
    defs[27] = {ExtendedBoneId::RightIndex,  "index.R",      13, 1, {-0.014f, -0.068f,      0.010f}};
    defs[28] = {ExtendedBoneId::RightMiddle, "middle.R",     13, 1, { 0.008f, -0.072f,      0.008f}};
    defs[29] = {ExtendedBoneId::LeftToe,     "toe.L",        16, 2, { 0.000f,  0.010f,      0.135f}};
    defs[30] = {ExtendedBoneId::RightToe,    "toe.R",        19, 2, { 0.000f,  0.010f,      0.135f}};
    defs[31] = {ExtendedBoneId::HairTailMid, "hair_tail.1",   5, 4, { 0.000f,  0.145f * h, -0.130f}};
    defs[32] = {ExtendedBoneId::HairTailTip, "hair_tail.2",  31, 4, { 0.000f, -0.135f * h, -0.025f}};
    defs[33] = {ExtendedBoneId::DrapeLeft,   "drape.L",       5, 4, {-0.095f,  0.155f * h, -0.048f}};
    defs[34] = {ExtendedBoneId::DrapeRight,  "drape.R",       5, 4, { 0.095f,  0.155f * h, -0.048f}};
    defs[35] = {ExtendedBoneId::SkirtHem,    "skirt_hem",     1, 4, { 0.000f, -0.160f * h,  0.000f}};
    return defs;
}

inline std::array<Mat4f, kExtendedBoneCount> evaluateRig36World(
    const std::array<ExtendedBoneDef, kExtendedBoneCount>& defs,
    const std::array<Mat4f, kHumanoidBoneCount>& baseWorld,
    const SecondaryDynamicsState& dyn) {
    std::array<Mat4f, kExtendedBoneCount> world{};
    for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
        world[i] = baseWorld[i];
    }

    auto evalChild = [&](size_t idx, const Vec3& rotDeg) {
        const auto& b = defs[idx];
        const Mat4f local = mat4Trs(b.restLocalPos, rotDeg);
        world[idx] = mat4Mul(world[static_cast<size_t>(b.parentIndex)], local);
    };

    evalChild(20, {dyn.jawPitchDeg, 0.0f, 0.0f});
    evalChild(21, {0.0f, dyn.eyeYawDeg, 0.0f});
    evalChild(22, {0.0f, dyn.eyeYawDeg, 0.0f});
    evalChild(23, {dyn.fingerCurlDeg * 0.55f, 0.0f, -15.0f});
    evalChild(24, {dyn.fingerCurlDeg, 0.0f, 0.0f});
    evalChild(25, {dyn.fingerCurlDeg * 1.08f, 0.0f, 0.0f});
    evalChild(26, {dyn.fingerCurlDeg * 0.55f, 0.0f,  15.0f});
    evalChild(27, {dyn.fingerCurlDeg, 0.0f, 0.0f});
    evalChild(28, {dyn.fingerCurlDeg * 1.08f, 0.0f, 0.0f});
    evalChild(29, dyn.leftToeDeg);
    evalChild(30, dyn.rightToeDeg);
    evalChild(31, dyn.hairTailMidDeg);
    evalChild(32, dyn.hairTailTipDeg);
    evalChild(33, dyn.drapeLeftDeg);
    evalChild(34, dyn.drapeRightDeg);
    evalChild(35, dyn.skirtHemDeg);
    return world;
}

inline Vec3 boneOrigin(const Mat4f& m) {
    return {m.m[12], m.m[13], m.m[14]};
}

inline Vec3 v3Cross(const Vec3& a, const Vec3& b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}

inline Vec3 v3Norm(const Vec3& v) {
    const float l = std::sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (l < 1e-6f) return {0.0f, 1.0f, 0.0f};
    return {v.x / l, v.y / l, v.z / l};
}

/**
 * Generates an articulated 3D Bone-Network Mesh (octahedral Blender-style bone diamonds
 * spanning every parent->child link + joint pivot caps) packed as interleaved float[7]
 * [px,py,pz, nx,ny,nz, boneColorGroup] + uint32_t indices for live X-Ray Rig visualization.
 */
inline void buildBoneNetworkMesh(const std::array<ExtendedBoneDef, kExtendedBoneCount>& defs,
                                 const std::array<Mat4f, kExtendedBoneCount>& world,
                                 std::vector<float>& outVerts7,
                                 std::vector<uint32_t>& outIdx) {
    outVerts7.clear();
    outIdx.clear();
    outVerts7.reserve(kExtendedBoneCount * 36 * 7);
    outIdx.reserve(kExtendedBoneCount * 36);

    auto pushTri = [&](const Vec3& a, const Vec3& b, const Vec3& c, float grp) {
        const Vec3 e1{b.x - a.x, b.y - a.y, b.z - a.z};
        const Vec3 e2{c.x - a.x, c.y - a.y, c.z - a.z};
        const Vec3 n = v3Norm(v3Cross(e1, e2));
        const uint32_t base = static_cast<uint32_t>(outVerts7.size() / 7);
        const Vec3 pts[3] = {a, b, c};
        for (int i = 0; i < 3; ++i) {
            outVerts7.push_back(pts[i].x);
            outVerts7.push_back(pts[i].y);
            outVerts7.push_back(pts[i].z);
            outVerts7.push_back(n.x);
            outVerts7.push_back(n.y);
            outVerts7.push_back(n.z);
            outVerts7.push_back(grp);
        }
        outIdx.push_back(base + 0);
        outIdx.push_back(base + 1);
        outIdx.push_back(base + 2);
    };

    auto pushOctaBone = [&](const Vec3& p0, const Vec3& p1, float radius, float grp) {
        const Vec3 dir{p1.x - p0.x, p1.y - p0.y, p1.z - p0.z};
        const float len = std::sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z);
        if (len < 0.008f) return;
        const Vec3 fwd{dir.x / len, dir.y / len, dir.z / len};
        const Vec3 ref = (std::fabs(fwd.y) < 0.9f) ? Vec3{0, 1, 0} : Vec3{1, 0, 0};
        const Vec3 right = v3Norm(v3Cross(ref, fwd));
        const Vec3 up = v3Norm(v3Cross(fwd, right));
        const float r = std::clamp(radius, 0.008f, len * 0.24f);
        const Vec3 mid{p0.x + fwd.x * (len * 0.22f), p0.y + fwd.y * (len * 0.22f), p0.z + fwd.z * (len * 0.22f)};

        const Vec3 ring[4] = {
            {mid.x + right.x * r, mid.y + right.y * r, mid.z + right.z * r},
            {mid.x + up.x * r,    mid.y + up.y * r,    mid.z + up.z * r},
            {mid.x - right.x * r, mid.y - right.y * r, mid.z - right.z * r},
            {mid.x - up.x * r,    mid.y - up.y * r,    mid.z - up.z * r},
        };
        for (int i = 0; i < 4; ++i) {
            const int j = (i + 1) & 3;
            pushTri(p0, ring[j], ring[i], grp);
            pushTri(p1, ring[i], ring[j], grp);
        }
    };

    auto pushJointDiamond = [&](const Vec3& c, float r, float grp) {
        const Vec3 px{c.x + r, c.y, c.z}, nx{c.x - r, c.y, c.z};
        const Vec3 py{c.x, c.y + r, c.z}, ny{c.x, c.y - r, c.z};
        const Vec3 pz{c.x, c.y, c.z + r}, nz{c.x, c.y, c.z - r};
        pushTri(py, pz, px, grp); pushTri(py, px, nz, grp);
        pushTri(py, nz, nx, grp); pushTri(py, nx, pz, grp);
        pushTri(ny, px, pz, grp); pushTri(ny, nz, px, grp);
        pushTri(ny, nx, nz, grp); pushTri(ny, pz, nx, grp);
    };

    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        const auto& b = defs[i];
        const Vec3 childPos = boneOrigin(world[i]);
        const float grp = static_cast<float>(b.colorGroup);
        pushJointDiamond(childPos, (i < 20) ? 0.017f : 0.010f, grp);
        if (b.parentIndex >= 0 && b.parentIndex < static_cast<int32_t>(kExtendedBoneCount)) {
            const Vec3 parentPos = boneOrigin(world[static_cast<size_t>(b.parentIndex)]);
            pushOctaBone(parentPos, childPos, (i < 20) ? 0.026f : 0.012f, grp);
        }
    }
}

inline float distToSegmentSq(const Vec3& p, const Vec3& a, const Vec3& b) {
    const float abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    const float len2 = abx * abx + aby * aby + abz * abz;
    if (len2 < 1e-8f) {
        const float dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z;
        return dx * dx + dy * dy + dz * dz;
    }
    const float t = std::clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2, 0.0f, 1.0f);
    const float cx = a.x + abx * t - p.x;
    const float cy = a.y + aby * t - p.y;
    const float cz = a.z + abz * t - p.z;
    return cx * cx + cy * cy + cz * cz;
}

inline std::array<Mat4f, kExtendedBoneCount> computeRestWorld36(
    const std::array<ExtendedBoneDef, kExtendedBoneCount>& defs) {
    std::array<Mat4f, kExtendedBoneCount> rest{};
    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        const Mat4f local = mat4Trs(defs[i].restLocalPos, Vec3{});
        if (defs[i].parentIndex >= 0 && defs[i].parentIndex < static_cast<int32_t>(i)) {
            rest[i] = mat4Mul(rest[static_cast<size_t>(defs[i].parentIndex)], local);
        } else {
            rest[i] = local;
        }
    }
    return rest;
}

/**
 * Exports a TRUE skinned GLB 2.0 compatible with Blender / Godot / Unity / Three.js:
 * - Full 36-bone articulated GLTF node hierarchy (nodes[0..35])
 * - Smooth 2-bone dual-weight linear blend skinning (JOINTS_0 UBYTE4 + WEIGHTS_0 FLOAT4)
 * - Exact inverseBindMatrices (36 x MAT4) + skins[0] binding mesh node 36 to bones 0..35
 * - POSITION min/max bounds per strict glTF 2.0 spec
 */
inline bool exportRiggedGlb(const CharacterMesh& mesh,
                            const std::array<ExtendedBoneDef, kExtendedBoneCount>& defs,
                            std::vector<uint8_t>& outGlb) {
    if (mesh.vertices.empty() || mesh.indices.empty() || (mesh.indices.size() % 3) != 0) {
        return false;
    }
    const uint32_t vCount = static_cast<uint32_t>(mesh.vertices.size());
    const uint32_t iCount = static_cast<uint32_t>(mesh.indices.size());
    const auto restWorld = computeRestWorld36(defs);

    std::vector<uint8_t> bin;
    auto appendRaw = [&](const void* ptr, size_t n) {
        const auto* b = reinterpret_cast<const uint8_t*>(ptr);
        bin.insert(bin.end(), b, b + n);
    };

    float minX = 1e9f, minY = 1e9f, minZ = 1e9f;
    float maxX = -1e9f, maxY = -1e9f, maxZ = -1e9f;
    const uint32_t posOff = 0, posLen = vCount * 12u;
    for (const auto& v : mesh.vertices) {
        minX = std::min(minX, v.position.x); maxX = std::max(maxX, v.position.x);
        minY = std::min(minY, v.position.y); maxY = std::max(maxY, v.position.y);
        minZ = std::min(minZ, v.position.z); maxZ = std::max(maxZ, v.position.z);
        appendRaw(&v.position.x, 4); appendRaw(&v.position.y, 4); appendRaw(&v.position.z, 4);
    }
    const uint32_t nrmOff = static_cast<uint32_t>(bin.size()), nrmLen = vCount * 12u;
    for (const auto& v : mesh.vertices) {
        appendRaw(&v.normal.x, 4); appendRaw(&v.normal.y, 4); appendRaw(&v.normal.z, 4);
    }
    const uint32_t uvOff = static_cast<uint32_t>(bin.size()), uvLen = vCount * 8u;
    for (const auto& v : mesh.vertices) {
        appendRaw(&v.uv.u, 4); appendRaw(&v.uv.v, 4);
    }

    // Automatic heat-like 2-bone skinning weights per vertex over active segments 1..35
    const uint32_t jointsOff = static_cast<uint32_t>(bin.size()), jointsLen = vCount * 4u;
    std::vector<float> weightData;
    weightData.reserve(static_cast<size_t>(vCount) * 4u);
    for (const auto& v : mesh.vertices) {
        uint8_t j0 = 1, j1 = 2;
        float d0 = 1e9f, d1 = 1e9f;
        for (size_t b = 1; b < kExtendedBoneCount; ++b) {
            const Vec3 pA = boneOrigin(restWorld[static_cast<size_t>(defs[b].parentIndex)]);
            const Vec3 pB = boneOrigin(restWorld[b]);
            const float d2 = distToSegmentSq(v.position, pA, pB);
            if (d2 < d0) {
                d1 = d0; j1 = j0;
                d0 = d2; j0 = static_cast<uint8_t>(b);
            } else if (d2 < d1) {
                d1 = d2; j1 = static_cast<uint8_t>(b);
            }
        }
        const float wRaw0 = 1.0f / (d0 + 0.0025f);
        const float wRaw1 = 1.0f / (d1 + 0.0025f);
        const float wSum = wRaw0 + wRaw1;
        const float w0 = wRaw0 / wSum;
        const float w1 = 1.0f - w0;
        const uint8_t jBytes[4] = {j0, j1, 0, 0};
        appendRaw(jBytes, 4);
        weightData.push_back(w0);
        weightData.push_back(w1);
        weightData.push_back(0.0f);
        weightData.push_back(0.0f);
    }

    const uint32_t weightsOff = static_cast<uint32_t>(bin.size());
    const uint32_t weightsLen = vCount * 16u;
    appendRaw(weightData.data(), weightsLen);

    const uint32_t ibmOff = static_cast<uint32_t>(bin.size());
    const uint32_t ibmLen = static_cast<uint32_t>(kExtendedBoneCount) * 64u;
    for (size_t b = 0; b < kExtendedBoneCount; ++b) {
        const Mat4f ibm = mat4InverseRigid(restWorld[b]);
        appendRaw(ibm.m.data(), 64u);
    }

    const uint32_t idxOff = static_cast<uint32_t>(bin.size()), idxLen = iCount * 4u;
    for (uint32_t idx : mesh.indices) appendRaw(&idx, 4);
    while ((bin.size() % 4u) != 0u) bin.push_back(0u);

    // Precompute children lists for the 36-bone GLTF node hierarchy
    std::array<std::vector<size_t>, kExtendedBoneCount> kids;
    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        if (defs[i].parentIndex >= 0 && defs[i].parentIndex < static_cast<int32_t>(kExtendedBoneCount)) {
            kids[static_cast<size_t>(defs[i].parentIndex)].push_back(i);
        }
    }

    std::ostringstream js;
    js << "{\"asset\":{\"version\":\"2.0\",\"generator\":\"RakanWS Engine 22.0 SkinnedRig36\"},"
       << "\"scene\":0,\"scenes\":[{\"nodes\":[0," << kExtendedBoneCount << "]}],"
       << "\"nodes\":[";
    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        if (i > 0) js << ",";
        js << "{\"name\":\"" << defs[i].name << "\",\"translation\":["
           << defs[i].restLocalPos.x << "," << defs[i].restLocalPos.y << "," << defs[i].restLocalPos.z << "]";
        if (!kids[i].empty()) {
            js << ",\"children\":[";
            for (size_t k = 0; k < kids[i].size(); ++k) {
                if (k > 0) js << ",";
                js << kids[i][k];
            }
            js << "]";
        }
        js << "}";
    }
    js << ",{\"name\":\"" << mesh.id << "_mesh\",\"mesh\":0,\"skin\":0}],"
       << "\"skins\":[{\"inverseBindMatrices\":6,\"skeleton\":0,\"joints\":[";
    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        if (i > 0) js << ",";
        js << i;
    }
    js << "]}],"
       << "\"buffers\":[{\"byteLength\":" << bin.size() << "}],"
       << "\"bufferViews\":["
       << "{\"buffer\":0,\"byteOffset\":" << posOff << ",\"byteLength\":" << posLen << ",\"target\":34962},"
       << "{\"buffer\":0,\"byteOffset\":" << nrmOff << ",\"byteLength\":" << nrmLen << ",\"target\":34962},"
       << "{\"buffer\":0,\"byteOffset\":" << uvOff  << ",\"byteLength\":" << uvLen  << ",\"target\":34962},"
       << "{\"buffer\":0,\"byteOffset\":" << jointsOff << ",\"byteLength\":" << jointsLen << ",\"target\":34962},"
       << "{\"buffer\":0,\"byteOffset\":" << weightsOff << ",\"byteLength\":" << weightsLen << ",\"target\":34962},"
       << "{\"buffer\":0,\"byteOffset\":" << ibmOff << ",\"byteLength\":" << ibmLen << "},"
       << "{\"buffer\":0,\"byteOffset\":" << idxOff << ",\"byteLength\":" << idxLen << ",\"target\":34963}],"
       << "\"accessors\":["
       << "{\"bufferView\":0,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC3\","
       << "\"min\":[" << minX << "," << minY << "," << minZ << "],\"max\":[" << maxX << "," << maxY << "," << maxZ << "]},"
       << "{\"bufferView\":1,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC3\"},"
       << "{\"bufferView\":2,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC2\"},"
       << "{\"bufferView\":3,\"componentType\":5121,\"count\":" << vCount << ",\"type\":\"VEC4\"},"
       << "{\"bufferView\":4,\"componentType\":5126,\"count\":" << vCount << ",\"type\":\"VEC4\"},"
       << "{\"bufferView\":6,\"componentType\":5125,\"count\":" << iCount << ",\"type\":\"SCALAR\"},"
       << "{\"bufferView\":5,\"componentType\":5126,\"count\":" << kExtendedBoneCount << ",\"type\":\"MAT4\"}],"
       << "\"meshes\":[{\"name\":\"" << mesh.id << "\",\"primitives\":[{\"attributes\":"
       << "{\"POSITION\":0,\"NORMAL\":1,\"TEXCOORD_0\":2,\"JOINTS_0\":3,\"WEIGHTS_0\":4},\"indices\":5}]}]}";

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

} // namespace rakan::character
