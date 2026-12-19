#include "character/motion_physics.h"
#include "character/skeleton_rig_v2.h"
#include "character/smooth_character_mesh.h"

#include <cassert>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>

using namespace rakan::character;

int main() {
    // 1. Validate 36-bone acyclic hierarchy
    SkeletonProfile sp;
    const auto defs = buildExtendedRig36(sp);
    assert(defs.size() == 36);
    assert(defs[0].parentIndex == -1);
    for (size_t i = 1; i < defs.size(); ++i) {
        assert(defs[i].parentIndex >= 0 && defs[i].parentIndex < static_cast<int32_t>(i));
    }

    // 2. Analytical 2-bone leg IK produces realistic knee bend & grounded reach
    const TwoBoneLegIkResult ikBent = solveTwoBoneLegIK(0.43f, 0.40f, 0.18f, 0.72f);
    assert(std::isfinite(ikBent.hipPitchDeg) && std::isfinite(ikBent.kneePitchDeg));
    assert(ikBent.kneePitchDeg > 15.0f && ikBent.kneePitchDeg < 110.0f);
    assert(ikBent.hipPitchDeg < -5.0f);

    // 3. Motion physics & wind secondary dynamics respond to windStrength & lookAtYawDeg
    MotionPhysicsParams mpCalm;
    mpCalm.clipId = 1; mpCalm.animTimeSec = 0.32f; mpCalm.windStrength = 0.0f; mpCalm.damping = 0.9f;
    MotionPhysicsParams mpWind = mpCalm;
    mpWind.windStrength = 1.6f; mpWind.damping = 0.25f; mpWind.lookAtYawDeg = 40.0f;

    HumanoidPose poseCalm = makeWalkClip().sample(0.32f);
    HumanoidPose poseWind = poseCalm;
    const auto dCalm = applyMotionPhysicsToPose(poseCalm, mpCalm);
    const auto dWind = applyMotionPhysicsToPose(poseWind, mpWind);
    assert(std::fabs(dWind.hairTailMidDeg.x - dCalm.hairTailMidDeg.x) > 8.0f);
    assert(std::fabs(dWind.skirtHemDeg.x - dCalm.skirtHemDeg.x) > 5.0f);
    assert(poseWind.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)].y > 15.0f);
    assert(dWind.eyeYawDeg > 5.0f);

    // 4. Bone network diamond mesh validates cleanly & covers all 5 bone color groups
    StandardHumanoidRig baseRig = buildStandardHumanoidRig(sp);
    rakan::JointPalette pal;
    std::array<rakan::Mat4f, kHumanoidBoneCount> baseWorld{};
    assert(baseRig.computeSkinPalette(poseWind.rotationsDeg, pal, poseWind.rootOffset, &baseWorld));
    const auto world36 = evaluateRig36World(defs, baseWorld, dWind);

    std::vector<float> boneVerts;
    std::vector<uint32_t> boneIdx;
    buildBoneNetworkMesh(defs, world36, boneVerts, boneIdx);
    assert(boneVerts.size() / 7 > 800);
    assert(boneIdx.size() % 3 == 0 && boneIdx.size() > 800);
    bool seenGroup[5] = {};
    for (size_t i = 0; i < boneVerts.size(); i += 7) {
        assert(std::isfinite(boneVerts[i]) && std::isfinite(boneVerts[i + 1]) && std::isfinite(boneVerts[i + 2]));
        int g = static_cast<int>(boneVerts[i + 6] + 0.5f);
        assert(g >= 0 && g <= 4);
        seenGroup[g] = true;
    }
    for (bool ok : seenGroup) assert(ok);

    // 5. Rigged GLB 2.0 export passes GlbParser and embeds all 36 bones in JSON
    SmoothCharacterParams scp;
    scp.hairStyle = 4; // shemagh
    scp.topStyle = 3;  // thobe
    scp.accessoryId = 2;
    scp.clipId = 1;
    scp.animTimeSec = 0.25f;
    scp.windStrength = 1.4f;
    scp.physicsDamping = 0.3f;
    scp.lookAtYawDeg = 28.0f;

    CharacterMesh mesh;
    std::vector<uint8_t> matIds;
    assert(buildSmoothCharacter(scp, mesh, matIds));

    std::vector<uint8_t> rigGlb;
    assert(exportRiggedGlb(mesh, defs, rigGlb));
    std::string_view jv;
    const uint8_t* bp = nullptr;
    size_t bs = 0;
    rakan::GlbImportReport rep;
    assert(rakan::GlbParser::extract_chunks(rigGlb.data(), rigGlb.size(), jv, bp, bs, rep));
    assert(jv.find("\"hair_tail.1\"") != std::string_view::npos);
    assert(jv.find("\"skirt_hem\"") != std::string_view::npos);
    assert(jv.find("\"toe.L\"") != std::string_view::npos);
    assert(jv.find("\"thumb.R\"") != std::string_view::npos);
    assert(jv.find("\"skins\":[{\"inverseBindMatrices\":5") != std::string_view::npos);
    assert(jv.find("\"JOINTS_0\":3,\"WEIGHTS_0\":4") != std::string_view::npos);
    assert(jv.find("\"materials\":[") != std::string_view::npos);
    assert(jv.find("\"animations\":[") != std::string_view::npos);
    assert(jv.find("\"name\":\"Walk\"") != std::string_view::npos);
    assert(jv.find("\"name\":\"Wave\"") != std::string_view::npos);
    assert(jv.find("\"name\":\"Combat\"") != std::string_view::npos);
    assert(jv.find("\"name\":\"Talk\"") != std::string_view::npos);
    assert(jv.find("\"name\":\"Victory\"") != std::string_view::npos);
    assert(jv.find("\"name\":\"Stealth\"") != std::string_view::npos);
    assert(jv.find("\"min\":[") != std::string_view::npos);
    assert(jv.find("\"skin\":0") != std::string_view::npos);

    std::cout << "RIG36_PHYSICS_TESTS_PASSED (bones=36, rigMeshTris=" << (boneIdx.size() / 3)
              << ", kneeDeg=" << ikBent.kneePitchDeg
              << ", rigGlb=" << rigGlb.size() << "B)\n";
    return 0;
}
