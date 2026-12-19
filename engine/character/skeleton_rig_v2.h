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

inline std::array<float, 4> eulerDegToQuatXYZW(const Vec3& rotDeg) {
    constexpr float kHalfDegToRad = (3.14159265359f / 180.0f) * 0.5f;
    const float hx = rotDeg.x * kHalfDegToRad;
    const float hy = rotDeg.y * kHalfDegToRad;
    const float hz = rotDeg.z * kHalfDegToRad;
    const float cx = std::cos(hx), sx = std::sin(hx);
    const float cy = std::cos(hy), sy = std::sin(hy);
    const float cz = std::cos(hz), sz = std::sin(hz);
    // Exact q = qz * qy * qx matching mat4Trs (R = Rz * Ry * Rx)
    float qx = sx * cy * cz - cx * sy * sz;
    float qy = cx * sy * cz + sx * cy * sz;
    float qz = cx * cy * sz - sx * sy * cz;
    float qw = cx * cy * cz + sx * sy * sz;
    const float len = std::sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
    if (len > 1e-6f) { qx /= len; qy /= len; qz /= len; qw /= len; }
    else { qx = 0.0f; qy = 0.0f; qz = 0.0f; qw = 1.0f; }
    return {qx, qy, qz, qw};
}

inline float srgbByteToLinear(uint32_t c) {
    const float s = static_cast<float>(c & 0xFFu) / 255.0f;
    return (s <= 0.04045f) ? (s / 12.92f) : std::pow((s + 0.055f) / 1.055f, 2.4f);
}

/**
 * Exports a COMPLETE, Khronos glTF 2.0 compatible skinned character (Engine 23.0):
 * - Full 36-bone articulated node hierarchy (nodes[0..35])
 * - Smooth 2-bone dual-weight linear blend skinning (JOINTS_0 UBYTE4 + WEIGHTS_0 FLOAT4)
 * - Exact inverseBindMatrices (36 x MAT4) + skins[0] binding mesh node 36 to bones 0..35
 * - Up to 11 colored PBR metallicRoughness materials[] split cleanly by SmoothMaterialId
 * - 3 embedded playable skeletal animation clips: "Idle", "Walk", "Wave"
 */
inline bool exportRiggedGlb(const CharacterMesh& mesh,
                            const std::array<ExtendedBoneDef, kExtendedBoneCount>& defs,
                            std::vector<uint8_t>& outGlb,
                            const std::vector<uint8_t>* matIds = nullptr,
                            const uint32_t* matColorsArgb11 = nullptr,
                            bool topIsArmor = false) {
    if (mesh.vertices.empty() || mesh.indices.empty() || (mesh.indices.size() % 3) != 0) {
        return false;
    }
    const uint32_t vCount = static_cast<uint32_t>(mesh.vertices.size());
    const uint32_t iCount = static_cast<uint32_t>(mesh.indices.size());
    const auto restWorld = computeRestWorld36(defs);

    static constexpr uint32_t kDefaultMatArgb[11] = {
        0xFFD9A780u, // 0 skin
        0xFF2B211Au, // 1 hair
        0xFF1F4E79u, // 2 top
        0xFF243447u, // 3 bottom
        0xFF1E1E22u, // 4 shoes
        0xFFF8FAFCu, // 5 eye white
        0xFF1E3A5Fu, // 6 iris
        0xFF241B15u, // 7 brow
        0xFF2B0E12u, // 8 mouth cavity
        0xFFB56E61u, // 9 lips
        0xFFCBD5E1u, // 10 metal accent
    };
    static constexpr const char* kMatNames[11] = {
        "Skin", "Hair", "Top", "Bottom", "Shoes", "EyeWhite",
        "Iris", "Brow", "Mouth", "Lips", "Metal"
    };
    const float kMatRough[11] = {
        0.62f, 0.56f, topIsArmor ? 0.26f : 0.78f, 0.80f, 0.45f,
        0.12f, 0.08f, 0.75f, 0.88f, 0.48f, 0.22f
    };
    const float kMatMetal[11] = {
        0.0f, 0.0f, topIsArmor ? 0.70f : 0.0f, 0.0f, 0.05f,
        0.0f, 0.0f, 0.0f, 0.0f, 0.0f, 0.88f
    };

    std::vector<uint8_t> bin;
    auto appendRaw = [&](const void* ptr, size_t n) {
        const auto* b = reinterpret_cast<const uint8_t*>(ptr);
        bin.insert(bin.end(), b, b + n);
    };
    auto align4 = [&]() { while ((bin.size() % 4u) != 0u) bin.push_back(0u); };

    // BufferViews 0..6: POS, NRM, UV, JOINTS_0, WEIGHTS_0, IBM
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
        const float w0 = wRaw0 / (wRaw0 + wRaw1);
        const uint8_t jBytes[4] = {j0, j1, 0, 0};
        appendRaw(jBytes, 4);
        weightData.push_back(w0);
        weightData.push_back(1.0f - w0);
        weightData.push_back(0.0f);
        weightData.push_back(0.0f);
    }
    const uint32_t weightsOff = static_cast<uint32_t>(bin.size()), weightsLen = vCount * 16u;
    appendRaw(weightData.data(), weightsLen);

    const uint32_t ibmOff = static_cast<uint32_t>(bin.size());
    const uint32_t ibmLen = static_cast<uint32_t>(kExtendedBoneCount) * 64u;
    for (size_t b = 0; b < kExtendedBoneCount; ++b) {
        const Mat4f ibm = mat4InverseRigid(restWorld[b]);
        appendRaw(ibm.m.data(), 64u);
    }

    // Group triangles by SmoothMaterialId (0..10) so each material becomes its own glTF primitive
    struct BvSpec { uint32_t off; uint32_t len; int32_t target; };
    struct AccSpec { uint32_t bv; int32_t comp; uint32_t count; const char* type; bool hasMinMax; float mn[3]; float mx[3]; };
    std::vector<BvSpec> bvs;
    std::vector<AccSpec> accs;
    bvs.push_back({posOff, posLen, 34962});
    bvs.push_back({nrmOff, nrmLen, 34962});
    bvs.push_back({uvOff, uvLen, 34962});
    bvs.push_back({jointsOff, jointsLen, 34962});
    bvs.push_back({weightsOff, weightsLen, 34962});
    bvs.push_back({ibmOff, ibmLen, 0});

    accs.push_back({0, 5126, vCount, "VEC3", true, {minX, minY, minZ}, {maxX, maxY, maxZ}});
    accs.push_back({1, 5126, vCount, "VEC3", false, {}, {}});
    accs.push_back({2, 5126, vCount, "VEC2", false, {}, {}});
    accs.push_back({3, 5121, vCount, "VEC4", false, {}, {}});
    accs.push_back({4, 5126, vCount, "VEC4", false, {}, {}});
    accs.push_back({5, 5126, static_cast<uint32_t>(kExtendedBoneCount), "MAT4", false, {}, {}});
    // Accessor 5 is inverseBindMatrices!

    struct PrimSpec { uint32_t idxAcc; uint32_t matIdx; };
    std::vector<PrimSpec> prims;
    const bool hasMats = (matIds != nullptr && matIds->size() == mesh.vertices.size());
    if (hasMats) {
        std::array<std::vector<uint32_t>, 11> buckets{};
        for (size_t i = 0; i < mesh.indices.size(); i += 3) {
            const uint32_t i0 = mesh.indices[i];
            const uint8_t m = std::min<uint8_t>(10u, (*matIds)[i0]);
            buckets[m].push_back(i0);
            buckets[m].push_back(mesh.indices[i + 1]);
            buckets[m].push_back(mesh.indices[i + 2]);
        }
        for (uint32_t m = 0; m < 11u; ++m) {
            if (buckets[m].empty()) continue;
            align4();
            const uint32_t off = static_cast<uint32_t>(bin.size());
            const uint32_t len = static_cast<uint32_t>(buckets[m].size() * 4u);
            appendRaw(buckets[m].data(), len);
            const uint32_t bvIdx = static_cast<uint32_t>(bvs.size());
            bvs.push_back({off, len, 34963});
            const uint32_t accIdx = static_cast<uint32_t>(accs.size());
            accs.push_back({bvIdx, 5125, static_cast<uint32_t>(buckets[m].size()), "SCALAR", false, {}, {}});
            prims.push_back({accIdx, m});
        }
    } else {
        align4();
        const uint32_t off = static_cast<uint32_t>(bin.size()), len = iCount * 4u;
        for (uint32_t idx : mesh.indices) appendRaw(&idx, 4);
        const uint32_t bvIdx = static_cast<uint32_t>(bvs.size());
        bvs.push_back({off, len, 34963});
        const uint32_t accIdx = static_cast<uint32_t>(accs.size());
        accs.push_back({bvIdx, 5125, iCount, "SCALAR", false, {}, {}});
        prims.push_back({accIdx, 0u});
    }

    // Build 3 embedded skeletal animation clips ("Idle", "Walk", "Wave")
    struct AnimChan { uint32_t sampler; uint32_t node; const char* path; };
    struct AnimSamp { uint32_t inputAcc; uint32_t outputAcc; };
    struct AnimClipOut { const char* name; std::vector<AnimSamp> samplers; std::vector<AnimChan> channels; };
    std::vector<AnimClipOut> animsOut;

    const auto addClip = [&](const char* clipName, const HumanoidClip& clip, bool overlayIdle, uint32_t samples) {
        AnimClipOut ac{clipName, {}, {}};
        const float dur = std::max(0.2f, clip.durationSec);
        std::vector<float> times(samples);
        std::vector<HumanoidPose> poses(samples);
        const HumanoidClip idleBase = makeIdleClip();
        for (uint32_t k = 0; k < samples; ++k) {
            const float tk = (samples > 1) ? (dur * static_cast<float>(k) / static_cast<float>(samples - 1)) : 0.0f;
            times[k] = tk;
            poses[k] = overlayIdle ? blendUpperBodyMask(idleBase.sample(tk), clip.sample(tk), 1.0f) : clip.sample(tk);
        }
        align4();
        const uint32_t tOff = static_cast<uint32_t>(bin.size());
        const uint32_t tLen = samples * 4u;
        appendRaw(times.data(), tLen);
        const uint32_t tBv = static_cast<uint32_t>(bvs.size());
        bvs.push_back({tOff, tLen, 0});
        const uint32_t tAcc = static_cast<uint32_t>(accs.size());
        accs.push_back({tBv, 5126, samples, "SCALAR", true, {0.0f, 0.0f, 0.0f}, {dur, 0.0f, 0.0f}});

        // Key skeletal bones 1..19 rotations + bone 1 (hips) translation
        const uint32_t animBones[] = {1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19};
        for (uint32_t bi : animBones) {
            align4();
            const uint32_t qOff = static_cast<uint32_t>(bin.size());
            const uint32_t qLen = samples * 16u;
            for (uint32_t k = 0; k < samples; ++k) {
                const auto q = eulerDegToQuatXYZW(poses[k].rotationsDeg[bi]);
                appendRaw(q.data(), 16u);
            }
            const uint32_t qBv = static_cast<uint32_t>(bvs.size());
            bvs.push_back({qOff, qLen, 0});
            const uint32_t qAcc = static_cast<uint32_t>(accs.size());
            accs.push_back({qBv, 5126, samples, "VEC4", false, {}, {}});
            const uint32_t sIdx = static_cast<uint32_t>(ac.samplers.size());
            ac.samplers.push_back({tAcc, qAcc});
            ac.channels.push_back({sIdx, bi, "rotation"});
        }
        // Hips translation channel (node 1)
        align4();
        const uint32_t trOff = static_cast<uint32_t>(bin.size());
        const uint32_t trLen = samples * 12u;
        const Vec3 baseHip = defs[1].restLocalPos;
        for (uint32_t k = 0; k < samples; ++k) {
            const float px = baseHip.x + poses[k].rootOffset.x;
            const float py = baseHip.y + poses[k].rootOffset.y;
            const float pz = baseHip.z + poses[k].rootOffset.z;
            appendRaw(&px, 4); appendRaw(&py, 4); appendRaw(&pz, 4);
        }
        const uint32_t trBv = static_cast<uint32_t>(bvs.size());
        bvs.push_back({trOff, trLen, 0});
        const uint32_t trAcc = static_cast<uint32_t>(accs.size());
        accs.push_back({trBv, 5126, samples, "VEC3", false, {}, {}});
        const uint32_t hsIdx = static_cast<uint32_t>(ac.samplers.size());
        ac.samplers.push_back({tAcc, trAcc});
        ac.channels.push_back({hsIdx, 1u, "translation"});

        animsOut.push_back(std::move(ac));
    };

    addClip("Idle", makeIdleClip(), false, 13u);
    addClip("Walk", makeWalkClip(), false, 17u);
    addClip("Wave", makeWaveClip(), true, 17u);
    addClip("Combat", makeCombatClip(), false, 19u);
    addClip("Talk", makeTalkClip(), false, 21u);
    addClip("Victory", makeVictoryClip(), false, 17u);
    addClip("Stealth", makeStealthClip(), false, 19u);

    align4();

    // Precompute children lists for the 36-bone GLTF node hierarchy
    std::array<std::vector<size_t>, kExtendedBoneCount> kids;
    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        if (defs[i].parentIndex >= 0 && defs[i].parentIndex < static_cast<int32_t>(kExtendedBoneCount)) {
            kids[static_cast<size_t>(defs[i].parentIndex)].push_back(i);
        }
    }

    std::ostringstream js;
    js << "{\"asset\":{\"version\":\"2.0\",\"generator\":\"RakanWS Engine 23.0 PBR+Skinned+Anim\"},"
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
       << "\"skins\":[{\"inverseBindMatrices\":5,\"skeleton\":0,\"joints\":[";
    for (size_t i = 0; i < kExtendedBoneCount; ++i) {
        if (i > 0) js << ",";
        js << i;
    }
    js << "]}],"
       << "\"materials\":[";
    for (size_t m = 0; m < 11u; ++m) {
        if (m > 0) js << ",";
        const uint32_t col = matColorsArgb11 ? matColorsArgb11[m] : kDefaultMatArgb[m];
        const float lr = srgbByteToLinear(col >> 16);
        const float lg = srgbByteToLinear(col >> 8);
        const float lb = srgbByteToLinear(col);
        js << "{\"name\":\"" << kMatNames[m] << "\",\"pbrMetallicRoughness\":{"
           << "\"baseColorFactor\":[" << lr << "," << lg << "," << lb << ",1],"
           << "\"metallicFactor\":" << kMatMetal[m] << ","
           << "\"roughnessFactor\":" << kMatRough[m] << "}}";
    }
    js << "],"
       << "\"buffers\":[{\"byteLength\":" << bin.size() << "}],"
       << "\"bufferViews\":[";
    for (size_t i = 0; i < bvs.size(); ++i) {
        if (i > 0) js << ",";
        js << "{\"buffer\":0,\"byteOffset\":" << bvs[i].off << ",\"byteLength\":" << bvs[i].len;
        if (bvs[i].target != 0) js << ",\"target\":" << bvs[i].target;
        js << "}";
    }
    js << "],\"accessors\":[";
    for (size_t i = 0; i < accs.size(); ++i) {
        if (i > 0) js << ",";
        js << "{\"bufferView\":" << accs[i].bv << ",\"componentType\":" << accs[i].comp
           << ",\"count\":" << accs[i].count << ",\"type\":\"" << accs[i].type << "\"";
        if (accs[i].hasMinMax) {
            if (std::string(accs[i].type) == "SCALAR") {
                js << ",\"min\":[" << accs[i].mn[0] << "],\"max\":[" << accs[i].mx[0] << "]";
            } else {
                js << ",\"min\":[" << accs[i].mn[0] << "," << accs[i].mn[1] << "," << accs[i].mn[2]
                   << "],\"max\":[" << accs[i].mx[0] << "," << accs[i].mx[1] << "," << accs[i].mx[2] << "]";
            }
        }
        js << "}";
    }
    js << "],\"meshes\":[{\"name\":\"" << mesh.id << "\",\"primitives\":[";
    for (size_t i = 0; i < prims.size(); ++i) {
        if (i > 0) js << ",";
        js << "{\"attributes\":{\"POSITION\":0,\"NORMAL\":1,\"TEXCOORD_0\":2,\"JOINTS_0\":3,\"WEIGHTS_0\":4},"
           << "\"indices\":" << prims[i].idxAcc << ",\"material\":" << prims[i].matIdx << "}";
    }
    js << "]}],\"animations\":[";
    for (size_t a = 0; a < animsOut.size(); ++a) {
        if (a > 0) js << ",";
        const auto& ac = animsOut[a];
        js << "{\"name\":\"" << ac.name << "\",\"samplers\":[";
        for (size_t s = 0; s < ac.samplers.size(); ++s) {
            if (s > 0) js << ",";
            js << "{\"input\":" << ac.samplers[s].inputAcc << ",\"output\":" << ac.samplers[s].outputAcc
               << ",\"interpolation\":\"LINEAR\"}";
        }
        js << "],\"channels\":[";
        for (size_t c = 0; c < ac.channels.size(); ++c) {
            if (c > 0) js << ",";
            js << "{\"sampler\":" << ac.channels[c].sampler
               << ",\"target\":{\"node\":" << ac.channels[c].node
               << ",\"path\":\"" << ac.channels[c].path << "\"}}";
        }
        js << "]}";
    }
    js << "]}";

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
