#pragma once

#include "../animation/pose_evaluator.h"
#include "../physics/physics_runtime_bridge.h"
#include "humanoid_skinning.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

struct HumanoidPose {
    std::array<Vec3, kHumanoidBoneCount> rotationsDeg{};
    Vec3 rootOffset{0.0f, 0.0f, 0.0f};
};

inline Vec3 lerpVec3(const Vec3& a, const Vec3& b, float t) {
    const float u = std::clamp(std::isfinite(t) ? t : 0.0f, 0.0f, 1.0f);
    return {
        a.x + (b.x - a.x) * u,
        a.y + (b.y - a.y) * u,
        a.z + (b.z - a.z) * u,
    };
}

inline HumanoidPose blendPose(const HumanoidPose& a, const HumanoidPose& b, float weight) {
    HumanoidPose out;
    out.rootOffset = lerpVec3(a.rootOffset, b.rootOffset, weight);
    for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
        out.rotationsDeg[i] = lerpVec3(a.rotationsDeg[i], b.rotationsDeg[i], weight);
    }
    return out;
}

inline bool isUpperBodyBone(HumanoidBoneId id) {
    switch (id) {
        case HumanoidBoneId::Chest:
        case HumanoidBoneId::Neck:
        case HumanoidBoneId::Head:
        case HumanoidBoneId::LeftShoulder:
        case HumanoidBoneId::LeftUpperArm:
        case HumanoidBoneId::LeftLowerArm:
        case HumanoidBoneId::LeftHand:
        case HumanoidBoneId::RightShoulder:
        case HumanoidBoneId::RightUpperArm:
        case HumanoidBoneId::RightLowerArm:
        case HumanoidBoneId::RightHand:
            return true;
        default:
            return false;
    }
}

inline HumanoidPose blendUpperBodyMask(const HumanoidPose& basePose,
                                       const HumanoidPose& actionPose,
                                       float actionWeight) {
    const float w = std::clamp(std::isfinite(actionWeight) ? actionWeight : 0.0f, 0.0f, 1.0f);
    HumanoidPose out = basePose;
    for (size_t i = 0; i < kHumanoidBoneCount; ++i) {
        if (isUpperBodyBone(static_cast<HumanoidBoneId>(i))) {
            out.rotationsDeg[i] = lerpVec3(basePose.rotationsDeg[i], actionPose.rotationsDeg[i], w);
        }
    }
    return out;
}

struct HumanoidKeyframe {
    float timeSec = 0.0f;
    HumanoidPose pose;
};

struct HumanoidClip {
    std::string name;
    float durationSec = 1.0f;
    bool loop = true;
    float rootSpeedMetersPerSec = 0.0f;
    std::vector<HumanoidKeyframe> keys;

    HumanoidPose sample(float t) const {
        if (keys.empty()) return {};
        if (keys.size() == 1) return keys.front().pose;
        float evalT = t;
        if (durationSec > 0.0f) {
            if (loop) {
                evalT = std::fmod(t, durationSec);
                if (evalT < 0.0f) evalT += durationSec;
            } else {
                evalT = std::clamp(t, 0.0f, durationSec);
            }
        }
        if (evalT <= keys.front().timeSec) return keys.front().pose;
        if (evalT >= keys.back().timeSec) return keys.back().pose;
        for (size_t i = 0; i + 1 < keys.size(); ++i) {
            const auto& a = keys[i];
            const auto& b = keys[i + 1];
            if (evalT >= a.timeSec && evalT <= b.timeSec) {
                const float span = b.timeSec - a.timeSec;
                const float u = (span > 1e-6f) ? (evalT - a.timeSec) / span : 0.0f;
                return blendPose(a.pose, b.pose, u);
            }
        }
        return keys.back().pose;
    }
};

inline HumanoidClip makeIdleClip() {
    HumanoidClip c;
    c.name = "idle";
    c.durationSec = 2.0f;
    c.loop = true;
    HumanoidPose p0, p1;
    p0.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {1.5f, 0.0f, 0.0f};
    p0.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {0.0f, 0.0f, -6.0f};
    p0.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {0.0f, 0.0f, 6.0f};
    p1.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {-1.5f, 0.0f, 0.0f};
    p1.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {0.0f, 0.0f, -8.0f};
    p1.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {0.0f, 0.0f, 8.0f};
    p1.rootOffset = {0.0f, 0.012f, 0.0f};
    c.keys = {{0.0f, p0}, {1.0f, p1}, {2.0f, p0}};
    return c;
}

inline HumanoidClip makeWalkClip() {
    HumanoidClip c;
    c.name = "walk";
    c.durationSec = 1.0f;
    c.loop = true;
    c.rootSpeedMetersPerSec = 1.4f;
    HumanoidPose a, b;
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-28.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {18.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {24.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {6.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {22.0f, 0.0f, -6.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-22.0f, 0.0f, 6.0f};
    a.rootOffset = {0.0f, 0.02f, 0.0f};

    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {24.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {6.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {-28.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {18.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-22.0f, 0.0f, -6.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {22.0f, 0.0f, 6.0f};
    b.rootOffset = {0.0f, 0.02f, 0.0f};

    c.keys = {{0.0f, a}, {0.5f, b}, {1.0f, a}};
    return c;
}

inline HumanoidClip makeRunClip() {
    HumanoidClip c;
    c.name = "run";
    c.durationSec = 0.65f;
    c.loop = true;
    c.rootSpeedMetersPerSec = 4.2f;
    HumanoidPose a, b;
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {10.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-55.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {50.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {38.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {22.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {46.0f, 0.0f, -10.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-75.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-46.0f, 0.0f, 10.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-75.0f, 0.0f, 0.0f};
    a.rootOffset = {0.0f, 0.055f, 0.0f};

    b = a;
    std::swap(b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)],
              b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)]);
    std::swap(b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)],
              b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)]);
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-46.0f, 0.0f, -10.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {46.0f, 0.0f, 10.0f};

    c.keys = {{0.0f, a}, {0.325f, b}, {0.65f, a}};
    return c;
}

inline HumanoidClip makeWaveClip() {
    HumanoidClip c;
    c.name = "wave";
    c.durationSec = 1.0f;
    c.loop = true;
    HumanoidPose a, b;
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-125.0f, 0.0f, 32.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-35.0f, 0.0f, -12.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {0.0f, 10.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-125.0f, 0.0f, 32.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-35.0f, 0.0f, 22.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {0.0f, 10.0f, 0.0f};
    c.keys = {{0.0f, a}, {0.5f, b}, {1.0f, a}};
    return c;
}

inline HumanoidClip makeCombatClip() {
    HumanoidClip c;
    c.name = "combat";
    c.durationSec = 1.1f;
    c.loop = true;
    HumanoidPose g, s;
    // Defensive fighter guard stance
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {12.0f, -18.0f, 0.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {6.0f, -12.0f, 0.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {-8.0f, 26.0f, 0.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-62.0f, 18.0f, -18.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-88.0f, 0.0f, 0.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-55.0f, -22.0f, 22.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-95.0f, 0.0f, 0.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-22.0f, 0.0f, -8.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {26.0f, 0.0f, 0.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {20.0f, 0.0f, 8.0f};
    g.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {22.0f, 0.0f, 0.0f};
    g.rootOffset = {0.0f, -0.055f, 0.0f};
    // Explosive cross strike
    s = g;
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {18.0f, 26.0f, 0.0f};
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {10.0f, 22.0f, 0.0f};
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {-12.0f, -38.0f, 0.0f};
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-95.0f, 0.0f, 8.0f};
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-12.0f, 0.0f, 0.0f};
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-42.0f, 28.0f, -24.0f};
    s.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-108.0f, 0.0f, 0.0f};
    s.rootOffset = {0.0f, -0.040f, 0.045f};
    c.keys = {{0.0f, g}, {0.32f, g}, {0.52f, s}, {0.72f, g}, {1.1f, g}};
    return c;
}

inline HumanoidClip makeTalkClip() {
    HumanoidClip c;
    c.name = "talk";
    c.durationSec = 2.4f;
    c.loop = true;
    HumanoidPose a, b, d;
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-26.0f, 12.0f, -14.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-62.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-38.0f, -16.0f, 18.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-78.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {4.0f, -6.0f, 3.0f};

    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-48.0f, 18.0f, -26.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-54.0f, 0.0f, -10.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-28.0f, -10.0f, 14.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-66.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {4.0f, 5.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {-4.0f, 8.0f, -3.0f};

    d.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-32.0f, 10.0f, -16.0f};
    d.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-72.0f, 0.0f, 0.0f};
    d.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-52.0f, -16.0f, 24.0f};
    d.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-46.0f, 0.0f, 8.0f};
    d.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {-2.0f, -4.0f, 0.0f};
    d.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {5.0f, 2.0f, 2.0f};
    c.keys = {{0.0f, a}, {0.8f, b}, {1.6f, d}, {2.4f, a}};
    return c;
}

inline HumanoidClip makeVictoryClip() {
    HumanoidClip c;
    c.name = "victory";
    c.durationSec = 1.8f;
    c.loop = true;
    HumanoidPose a, b;
    // Proud chest lift, both fists raised skyward, dynamic bounce!
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {-8.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {-10.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {-14.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-148.0f, 0.0f, -26.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-36.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-148.0f, 0.0f, 26.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-36.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-6.0f, 0.0f, -8.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {-6.0f, 0.0f, 8.0f};
    a.rootOffset = {0.0f, 0.0f, 0.0f};

    b = a;
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-162.0f, 0.0f, -34.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-18.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-162.0f, 0.0f, 34.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-18.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-14.0f, 0.0f, -10.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {20.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {-14.0f, 0.0f, 10.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {20.0f, 0.0f, 0.0f};
    b.rootOffset = {0.0f, 0.075f, 0.0f};
    c.keys = {{0.0f, a}, {0.45f, b}, {0.9f, a}, {1.35f, b}, {1.8f, a}};
    return c;
}

inline HumanoidClip makeStealthClip() {
    HumanoidClip c;
    c.name = "stealth";
    c.durationSec = 2.0f;
    c.loop = true;
    HumanoidPose a, b;
    // Tactical crouched sneak with wide bent knees and forward spine lean
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {26.0f, -8.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {14.0f, -4.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {-28.0f, 10.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-42.0f, 14.0f, -24.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-74.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-18.0f, -12.0f, 24.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-62.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-52.0f, 0.0f, -10.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {68.0f, 0.0f, 0.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {-16.0f, 0.0f, 10.0f};
    a.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {58.0f, 0.0f, 0.0f};
    a.rootOffset = {0.0f, -0.145f, 0.0f};

    b = a;
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)] = {26.0f, 8.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)] = {14.0f, 4.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)] = {-28.0f, -10.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperArm)] = {-18.0f, 12.0f, -24.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerArm)] = {-62.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperArm)] = {-42.0f, -14.0f, 24.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerArm)] = {-74.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)] = {-16.0f, 0.0f, -10.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)] = {58.0f, 0.0f, 0.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)] = {-52.0f, 0.0f, 10.0f};
    b.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)] = {68.0f, 0.0f, 0.0f};
    b.rootOffset = {0.0f, -0.155f, 0.0f};
    c.keys = {{0.0f, a}, {1.0f, b}, {2.0f, a}};
    return c;
}

struct EvaluatedAnimationFrame {
    HumanoidPose pose;
    Vec3 rootMotionDelta{0.0f, 0.0f, 0.0f};
    float desiredForwardSpeed = 0.0f;
};

/**
 * Reuses rakan::AnimationPlayer for deterministic clock/seek/loop/speed semantics
 * and rakan::TransformOwner for root motion ownership arbitration.
 */
class CharacterAnimationMixer {
public:
    CharacterAnimationMixer()
        : idle_(makeIdleClip()), walk_(makeWalkClip()), run_(makeRunClip()), wave_(makeWaveClip()) {
        player_.set_duration(2.0f);
        player_.set_loop(true);
        player_.set_speed(1.0f);
        player_.play();
    }

    void setLocomotionBlend(float speed01) {
        locomotion01_ = std::isfinite(speed01) ? std::clamp(speed01, 0.0f, 1.0f) : 0.0f;
    }

    void setActionWeight(float w01) {
        actionWeight_ = std::isfinite(w01) ? std::clamp(w01, 0.0f, 1.0f) : 0.0f;
    }

    void setRootMotionOwner(rakan::TransformOwner owner) { rootOwner_ = owner; }
    rakan::TransformOwner rootMotionOwner() const { return rootOwner_; }

    void setSpeed(float speed) { player_.set_speed(speed); }
    void setLoop(bool loop) { player_.set_loop(loop); }
    void play() { player_.play(); }
    void pause() { player_.pause(); }
    void seek(float t) { player_.seek(t); }
    float time() const { return player_.time(); }

    EvaluatedAnimationFrame step(float dtSec) {
        const float safeDt = (std::isfinite(dtSec) && dtSec > 0.0f) ? dtSec : 0.0f;
        player_.advance(safeDt);
        const float t = player_.time();

        HumanoidPose loco;
        float speedMps = 0.0f;
        if (locomotion01_ <= 0.5f) {
            const float u = locomotion01_ * 2.0f;
            loco = blendPose(idle_.sample(t), walk_.sample(t), u);
            speedMps = walk_.rootSpeedMetersPerSec * u;
        } else {
            const float u = (locomotion01_ - 0.5f) * 2.0f;
            loco = blendPose(walk_.sample(t), run_.sample(t), u);
            speedMps = walk_.rootSpeedMetersPerSec +
                       (run_.rootSpeedMetersPerSec - walk_.rootSpeedMetersPerSec) * u;
        }

        EvaluatedAnimationFrame frame;
        frame.pose = (actionWeight_ > 0.0f)
            ? blendUpperBodyMask(loco, wave_.sample(t), actionWeight_)
            : loco;
        frame.desiredForwardSpeed = speedMps;

        if (rootOwner_ == rakan::TransformOwner::Animation) {
            frame.rootMotionDelta = {0.0f, 0.0f, speedMps * safeDt};
        } else {
            // Physics or Manual owns root translation
            frame.rootMotionDelta = {0.0f, 0.0f, 0.0f};
        }
        return frame;
    }

private:
    rakan::AnimationPlayer player_;
    HumanoidClip idle_;
    HumanoidClip walk_;
    HumanoidClip run_;
    HumanoidClip wave_;
    float locomotion01_ = 0.0f;
    float actionWeight_ = 0.0f;
    rakan::TransformOwner rootOwner_ = rakan::TransformOwner::Physics;
};

struct TwoBoneIkResult {
    Vec3 midPos;
    Vec3 endPos;
    float targetError = 0.0f;
    bool clampedToReach = false;
};

/**
 * Analytical 2-bone IK solver (law of cosines + pole vector plane).
 * Handles arm (elbow) and leg (knee) chains with guaranteed finite, clamped output.
 */
inline TwoBoneIkResult solveTwoBoneIk(const Vec3& root,
                                      const Vec3& target,
                                      const Vec3& poleDir,
                                      float lenA,
                                      float lenB) {
    TwoBoneIkResult res;
    const float a = std::max(0.01f, lenA);
    const float b = std::max(0.01f, lenB);

    Vec3 d{target.x - root.x, target.y - root.y, target.z - root.z};
    float dist = std::sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
    if (dist < 1e-5f) {
        d = {0.0f, -1.0f, 0.0f};
        dist = 1.0f;
    }
    const Vec3 dir{d.x / dist, d.y / dist, d.z / dist};

    const float minReach = std::fabs(a - b) + 0.005f;
    const float maxReach = (a + b) - 0.001f;
    float clampedDist = dist;
    if (dist > maxReach) {
        clampedDist = maxReach;
        res.clampedToReach = true;
    } else if (dist < minReach) {
        clampedDist = minReach;
        res.clampedToReach = true;
    }

    // Orthonormal pole axis perpendicular to dir
    const float pDot = poleDir.x * dir.x + poleDir.y * dir.y + poleDir.z * dir.z;
    Vec3 bend{poleDir.x - dir.x * pDot, poleDir.y - dir.y * pDot, poleDir.z - dir.z * pDot};
    float bendLen = std::sqrt(bend.x * bend.x + bend.y * bend.y + bend.z * bend.z);
    if (bendLen < 1e-5f) {
        bend = (std::fabs(dir.y) < 0.9f) ? Vec3{0.0f, 1.0f, 0.0f} : Vec3{0.0f, 0.0f, 1.0f};
        const float qDot = bend.x * dir.x + bend.y * dir.y + bend.z * dir.z;
        bend = {bend.x - dir.x * qDot, bend.y - dir.y * qDot, bend.z - dir.z * qDot};
        bendLen = std::sqrt(bend.x * bend.x + bend.y * bend.y + bend.z * bend.z);
    }
    bend = {bend.x / bendLen, bend.y / bendLen, bend.z / bendLen};

    const float cosA = std::clamp((a * a + clampedDist * clampedDist - b * b) / (2.0f * a * clampedDist), -1.0f, 1.0f);
    const float sinA = std::sqrt(std::max(0.0f, 1.0f - cosA * cosA));
    const float along = a * cosA;
    const float perp = a * sinA;

    res.midPos = {
        root.x + dir.x * along + bend.x * perp,
        root.y + dir.y * along + bend.y * perp,
        root.z + dir.z * along + bend.z * perp,
    };
    res.endPos = {
        root.x + dir.x * clampedDist,
        root.y + dir.y * clampedDist,
        root.z + dir.z * clampedDist,
    };
    const float ex = res.endPos.x - target.x;
    const float ey = res.endPos.y - target.y;
    const float ez = res.endPos.z - target.z;
    res.targetError = std::sqrt(ex * ex + ey * ey + ez * ez);
    return res;
}

/**
 * Retargets a humanoid pose from source proportions to target proportions,
 * scaling root height offset by leg ratio while preserving local joint angles.
 */
inline HumanoidPose retargetPose(const HumanoidPose& src,
                                 const SkeletonProfile& srcProfile,
                                 const SkeletonProfile& dstProfile) {
    SkeletonProfile sp = srcProfile;
    SkeletonProfile dp = dstProfile;
    sp.clamp();
    dp.clamp();
    const float srcLeg = sp.heightScale * sp.limbLengthScale;
    const float dstLeg = dp.heightScale * dp.limbLengthScale;
    const float legRatio = dstLeg / std::max(0.1f, srcLeg);

    HumanoidPose out = src;
    out.rootOffset.x *= legRatio;
    out.rootOffset.y *= legRatio;
    out.rootOffset.z *= legRatio;
    return out;
}

} // namespace rakan::character
