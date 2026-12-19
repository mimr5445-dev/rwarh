#include "../character/humanoid_skinning.h"

#include <cassert>
#include <chrono>
#include <cmath>
#include <iostream>

int main() {
    using namespace rakan;
    using namespace rakan::character;

    // 1. Two distinct body profiles sharing exact 20-bone humanoid rig
    SkeletonProfile tallBroad{1.18f, 1.20f, 1.05f, 1.15f, 0.95f};
    SkeletonProfile compactNarrow{0.84f, 0.86f, 0.95f, 0.88f, 1.05f};
    StandardHumanoidRig rigA = buildStandardHumanoidRig(tallBroad);
    StandardHumanoidRig rigB = buildStandardHumanoidRig(compactNarrow);
    assert(rigA.validate() && rigB.validate());
    assert(rigA.bones.size() == kHumanoidBoneCount);
    assert(rigA.findBone("head") == static_cast<int32_t>(HumanoidBoneId::Head));

    // Verify inverse bind matrices satisfy bindWorld * IBM == I
    const auto worldA = rigA.computeBindWorldMatrices();
    for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
        const Mat4f prod = mat4Mul(worldA[i], rigA.bones[i].inverseBindMatrix);
        assert(std::fabs(prod.m[0] - 1.0f) < 1e-4f);
        assert(std::fabs(prod.m[5] - 1.0f) < 1e-4f);
        assert(std::fabs(prod.m[10] - 1.0f) < 1e-4f);
        assert(std::fabs(prod.m[12]) < 1e-4f);
        assert(std::fabs(prod.m[13]) < 1e-4f);
        assert(std::fabs(prod.m[14]) < 1e-4f);
    }

    // 2. Bind mesh to both rigs via SkinningValidator
    CharacterMesh mesh = buildBaseHumanoidMesh();
    std::vector<VertexSkinInfluence> infA, infB;
    assert(bindMeshToHumanoidRig(mesh, rigA, infA));
    assert(bindMeshToHumanoidRig(mesh, rigB, infB));
    assert(infA.size() == mesh.vertices.size());
    for (const auto& inf : infA) {
        const float sum = inf.weights[0] + inf.weights[1] + inf.weights[2] + inf.weights[3];
        assert(std::fabs(sum - 1.0f) < 1e-4f);
    }

    // 3. Extreme poses clamped by joint limits (no NaN / inversion / explosion)
    std::array<Vec3, kHumanoidBoneCount> extreme{};
    extreme[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {999.0f, -999.0f, 999.0f};
    extreme[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-999.0f, 500.0f, 0.0f};
    extreme[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {-500.0f, 0.0f, 500.0f};
    extreme[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {999.0f, 0.0f, -500.0f};

    JointPalette palette;
    std::array<Mat4f, kHumanoidBoneCount> posedWorld{};
    assert(rigA.computeSkinPalette(extreme, palette, {}, &posedWorld));

    auto t0 = std::chrono::steady_clock::now();
    std::vector<Vertex> skinned;
    for (int i = 0; i < 1000; ++i) {
        assert(skinVerticesCpu(mesh, infA, palette, skinned));
    }
    auto t1 = std::chrono::steady_clock::now();
    const auto us = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();

    for (const auto& v : skinned) {
        assert(std::isfinite(v.position.x) && std::isfinite(v.position.y) && std::isfinite(v.position.z));
        assert(std::fabs(v.position.x) < 10.0f && std::fabs(v.position.y) < 10.0f);
        const float nlen = std::sqrt(v.normal.x * v.normal.x + v.normal.y * v.normal.y + v.normal.z * v.normal.z);
        assert(std::fabs(nlen - 1.0f) < 1e-2f);
    }

    std::cout << "CHARACTER_SKINNING_RIG_TESTS_PASSED (bones=" << kHumanoidBoneCount
              << ", 1000 CPU skins: " << us << " us host CPU)\n";
    return 0;
}
