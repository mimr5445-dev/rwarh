#include "../character/facial_rig.h"

#include <cassert>
#include <chrono>
#include <cmath>
#include <iostream>

int main() {
    using namespace rakan::character;

    // 1. Three+ distinct face shapes sharing exact topology and watertight neck seam ring
    CharacterMesh neutral = buildHeadMesh(makeFacePreset("neutral"));
    CharacterMesh angular = buildHeadMesh(makeFacePreset("angular"));
    CharacterMesh soft = buildHeadMesh(makeFacePreset("soft"));
    CharacterMesh broad = buildHeadMesh(makeFacePreset("broad"));

    assert(neutral.validate().valid);
    assert(angular.validate().valid);
    assert(soft.validate().valid);
    assert(broad.validate().valid);

    assert(neutral.vertices.size() == angular.vertices.size());
    assert(neutral.vertices.size() == soft.vertices.size());
    assert(neutral.vertices.size() == broad.vertices.size());
    assert(neutral.indices.size() == angular.indices.size());

    // Neck seam ring (ring 0) must stay identical across all shapes
    const auto seam = buildNeckSeamRing();
    for (uint32_t i = 0; i < kNeckRingSegments; ++i) {
        assert(std::fabs(angular.vertices[i].position.x - seam[i].x) < 1e-5f);
        assert(std::fabs(broad.vertices[i].position.y - seam[i].y) < 1e-5f);
        assert(std::fabs(soft.vertices[i].position.z - seam[i].z) < 1e-5f);
    }

    // Jaw vertices differ measurably between broad and angular
    const float broadJawX = std::fabs(broad.vertices[kNeckRingSegments].position.x);
    const float angularJawX = std::fabs(angular.vertices[kNeckRingSegments].position.x);
    assert(broadJawX > angularJawX + 0.01f);

    // 2. Expression Controller blending & conflict resolution
    ExpressionController ctrl;
    ctrl.setWeight("expr.smile", 1.0f);
    ctrl.setWeight("expr.frown", 1.0f);
    ctrl.setWeight("expr.surprise", 1.0f);
    ctrl.setWeight("expr.blink_left", 1.0f);
    EyeAndJawState ej{45.0f, -35.0f, 50.0f, 0.2f, 1.4f}; // intentionally out of bounds
    ctrl.setEyeAndJaw(ej);
    assert(ctrl.eyeAndJaw().gazeYawDeg == 30.0f);
    assert(ctrl.eyeAndJaw().gazePitchDeg == -20.0f);
    assert(ctrl.eyeAndJaw().jawOpenDeg == 35.0f);
    assert(ctrl.eyeAndJaw().rightLidClosed == 1.0f);

    auto resolved = ctrl.evaluateResolvedMorphWeights();
    auto findW = [&](const std::string& k) {
        for (const auto& kv : resolved) if (kv.first == k) return kv.second;
        return -1.0f;
    };
    assert(findW("expr.smile") < 0.25f);   // Dampened by frown conflict
    assert(findW("expr.surprise") < 0.35f); // Suppressed by blink override
    assert(findW("expr.jaw_open") > 0.99f);

    // 3. Apply morph targets & benchmark 1,000 updates on host CPU
    const auto targets = buildStandardFacialMorphTargets();
    assert(targets.size() == 10);
    auto t0 = std::chrono::steady_clock::now();
    for (int i = 0; i < 1000; ++i) {
        CharacterMesh m = neutral;
        applyMorphTargets(m, targets, resolved);
        if (i == 0) assert(m.validate().valid);
    }
    auto t1 = std::chrono::steady_clock::now();
    const auto us = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();

    // 4. Viseme channel contract (pre-requisite before audio lip-sync)
    VisemeState vs;
    vs.clear();
    assert(vs.setWeight(VisemeChannel::AA, 0.8f));
    assert(vs.setWeight(VisemeChannel::OH, 1.5f)); // clamped to 1.0
    assert(!vs.setWeight(VisemeChannel::AA, NAN));
    assert(std::fabs(vs.totalWeight() - 1.8f) < 1e-5f);

    std::cout << "CHARACTER_FACIAL_RIG_TESTS_PASSED (1000 morph updates: " << us << " us host CPU)\n";
    return 0;
}
