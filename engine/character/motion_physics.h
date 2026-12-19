#pragma once

#include "character_animation.h"
#include "humanoid_skinning.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

namespace rakan::character {

/**
 * Analytical Two-Bone IK solver (Law of Cosines) for hip/knee flexion in the sagittal plane.
 * Keeps planted feet grounded at y = 0.0f without ice-skating or floor penetration.
 */
struct TwoBoneLegIkResult {
    float hipPitchDeg = 0.0f;
    float kneePitchDeg = 0.0f;
    float anklePitchDeg = 0.0f;
    float clampedTargetDist = 0.0f;
};

inline TwoBoneLegIkResult solveTwoBoneLegIK(float thighLen,
                                            float shinLen,
                                            float targetForwardZ,
                                            float targetDownY) {
    constexpr float kRadToDeg = 180.0f / 3.14159265359f;
    TwoBoneLegIkResult out;
    const float l1 = std::max(0.05f, thighLen);
    const float l2 = std::max(0.05f, shinLen);
    const float fz = std::isfinite(targetForwardZ) ? targetForwardZ : 0.0f;
    const float dy = std::isfinite(targetDownY) ? std::max(0.05f, targetDownY) : (l1 + l2);

    const float rawDist = std::sqrt(fz * fz + dy * dy);
    const float minReach = std::fabs(l1 - l2) + 0.02f;
    const float maxReach = (l1 + l2) - 0.004f;
    const float d = std::clamp(rawDist, minReach, maxReach);
    out.clampedTargetDist = d;

    // Law of cosines for knee bend angle
    const float cosKnee = std::clamp((l1 * l1 + l2 * l2 - d * d) / (2.0f * l1 * l2), -1.0f, 1.0f);
    const float kneeInterior = std::acos(cosKnee);
    const float kneeBend = 3.14159265359f - kneeInterior; // 0 = straight, >0 = bent back

    const float cosHipOff = std::clamp((l1 * l1 + d * d - l2 * l2) / (2.0f * l1 * d), -1.0f, 1.0f);
    const float hipOffset = std::acos(cosHipOff);
    const float dirAngle = std::atan2(fz, dy); // forward swing positive

    // Negative X rotation raises thigh forward in our right-handed Y-up rig
    out.hipPitchDeg = std::clamp(-(dirAngle + hipOffset) * kRadToDeg, -85.0f, 65.0f);
    out.kneePitchDeg = std::clamp(kneeBend * kRadToDeg, 0.0f, 130.0f);
    // Keep foot sole roughly flat during stance
    out.anklePitchDeg = std::clamp(-(out.hipPitchDeg + out.kneePitchDeg) * 0.65f, -35.0f, 35.0f);
    return out;
}

struct MotionPhysicsParams {
    int32_t clipId = 0;         // 0=idle, 1=walk, 2=run, 3=wave
    float animTimeSec = 0.0f;
    float windStrength = 0.35f; // [0..2.0]
    float damping = 0.55f;      // [0.1..1.0] (higher = calmer, lower = livelier bounce)
    float lookAtYawDeg = 0.0f;  // [-65..65]
    float gazeYawDeg = 0.0f;    // [-25..25]
    float lipSyncJawDeg = 0.0f; // [0..26]
    float heightScale = 1.0f;
    float limbLengthScale = 1.0f;

    void clamp() {
        auto cf = [](float v, float lo, float hi, float fb) {
            return std::isfinite(v) ? std::clamp(v, lo, hi) : fb;
        };
        windStrength = cf(windStrength, 0.0f, 2.0f, 0.35f);
        damping = cf(damping, 0.1f, 1.0f, 0.55f);
        lookAtYawDeg = cf(lookAtYawDeg, -65.0f, 65.0f, 0.0f);
        gazeYawDeg = cf(gazeYawDeg, -25.0f, 25.0f, 0.0f);
        lipSyncJawDeg = cf(lipSyncJawDeg, 0.0f, 26.0f, 0.0f);
        heightScale = cf(heightScale, 0.78f, 1.26f, 1.0f);
        limbLengthScale = cf(limbLengthScale, 0.82f, 1.22f, 1.0f);
    }
};

struct SecondaryDynamicsState {
    // Bone-space Euler deltas (degrees)
    Vec3 hairTailMidDeg{};
    Vec3 hairTailTipDeg{};
    Vec3 drapeLeftDeg{};
    Vec3 drapeRightDeg{};
    Vec3 skirtHemDeg{};
    Vec3 leftToeDeg{};
    Vec3 rightToeDeg{};
    float fingerCurlDeg = 18.0f;
    float breathChestPitchDeg = 0.0f;
    float eyeYawDeg = 0.0f;
    float jawPitchDeg = 0.0f;
    float footPlantLiftY = 0.0f;
};

/**
 * Evaluates physically motivated spring-damper secondary motion, counter-rotation,
 * analytical 2-bone foot-plant IK, finger curl, breathing, and multi-bone Look-At.
 * Deterministic and stateless per (time, wind, damping) so host/CI/Android match bit-for-bit.
 */
inline SecondaryDynamicsState applyMotionPhysicsToPose(HumanoidPose& pose,
                                                       const MotionPhysicsParams& raw) {
    MotionPhysicsParams p = raw;
    p.clamp();
    SecondaryDynamicsState dyn;

    const float t = std::isfinite(p.animTimeSec) ? p.animTimeSec : 0.0f;
    const float bounce = 1.15f - p.damping * 0.75f; // [0.40 .. 1.075]
    const float w = p.windStrength;
    const float omega = (p.clipId == 2) ? 9.666f : (p.clipId == 1 ? 6.28318f : 3.14159f);
    const float motionAmp = (p.clipId == 2) ? 1.0f : (p.clipId == 1 ? 0.58f : 0.08f);

    // 1. Subtle breathing ribcage & clavicle expansion
    const float breath = std::sin(t * 2.2f);
    dyn.breathChestPitchDeg = breath * 1.4f;
    pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)].x += dyn.breathChestPitchDeg;
    pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftShoulder)].z -= breath * 0.8f;
    pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightShoulder)].z += breath * 0.8f;

    // 2. Hip/Chest counter-rotation (removes robotic stiffness on walk/run)
    if (p.clipId == 1 || p.clipId == 2) {
        const float twist = std::sin(t * omega) * (p.clipId == 2 ? 11.0f : 6.5f);
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Hips)].y += twist * 0.65f;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Spine)].y -= twist * 0.55f;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Chest)].y -= twist * 0.55f;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)].y += twist * 0.25f;
        // Lateral weight shift / sway over stance leg
        pose.rootOffset.x += std::sin(t * omega) * (p.clipId == 2 ? 0.024f : 0.018f);
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Hips)].z +=
            std::sin(t * omega) * (p.clipId == 2 ? 3.5f : 2.2f);
    }

    // 3. Analytical Two-Bone Leg IK + Ground Foot-Plant for walk & run
    const float thighLen = 0.43f * p.heightScale * p.limbLengthScale;
    const float shinLen = 0.40f * p.heightScale * p.limbLengthScale;
    const float hipRestHeight = thighLen + shinLen + 0.045f * p.heightScale;

    if (p.clipId == 1 || p.clipId == 2) {
        const float strideZ = (p.clipId == 2) ? 0.34f : 0.22f;
        const float liftH = (p.clipId == 2) ? 0.16f : 0.065f;
        const float phL = std::sin(t * omega);
        const float phR = -phL;
        const float lLift = std::max(0.0f, std::cos(t * omega)) * liftH;
        const float rLift = std::max(0.0f, -std::cos(t * omega)) * liftH;

        const float drop = (p.clipId == 2 ? 0.065f : 0.032f) * p.heightScale +
                           std::fabs(phL) * (p.clipId == 2 ? 0.04f : 0.022f) * p.heightScale;
        const float hipDown = std::max(0.25f, hipRestHeight - drop - 0.04f * p.heightScale);

        const TwoBoneLegIkResult ikL = solveTwoBoneLegIK(thighLen, shinLen, phL * strideZ, hipDown - lLift);
        const TwoBoneLegIkResult ikR = solveTwoBoneLegIK(thighLen, shinLen, phR * strideZ, hipDown - rLift);

        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftUpperLeg)].x = ikL.hipPitchDeg;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftLowerLeg)].x = ikL.kneePitchDeg;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::LeftFoot)].x = ikL.anklePitchDeg;

        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightUpperLeg)].x = ikR.hipPitchDeg;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightLowerLeg)].x = ikR.kneePitchDeg;
        pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::RightFoot)].x = ikR.anklePitchDeg;

        pose.rootOffset.y = -drop + std::fabs(std::cos(t * omega)) * (p.clipId == 2 ? 0.045f : 0.015f);
        dyn.footPlantLiftY = pose.rootOffset.y;

        // Toe-off push flexion when foot moves behind pelvis
        dyn.leftToeDeg.x = std::max(0.0f, -phL) * (p.clipId == 2 ? 28.0f : 16.0f);
        dyn.rightToeDeg.x = std::max(0.0f, -phR) * (p.clipId == 2 ? 28.0f : 16.0f);
    }

    // 4. Natural finger curl per clip
    if (p.clipId == 2) dyn.fingerCurlDeg = 68.0f;      // athletic run fist
    else if (p.clipId == 3) dyn.fingerCurlDeg = 6.0f;  // open greeting wave
    else if (p.clipId == 1) dyn.fingerCurlDeg = 28.0f; // relaxed walk curl
    else dyn.fingerCurlDeg = 18.0f + breath * 2.5f;    // natural idle curl

    // 5. Multi-bone Look-At (Neck 30% + Head 50% + Eyes 20% + gaze offset)
    pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Neck)].y += p.lookAtYawDeg * 0.30f;
    pose.rotationsDeg[static_cast<size_t>(HumanoidBoneId::Head)].y += p.lookAtYawDeg * 0.50f;
    dyn.eyeYawDeg = std::clamp(p.lookAtYawDeg * 0.20f + p.gazeYawDeg, -28.0f, 28.0f);
    dyn.jawPitchDeg = p.lipSyncJawDeg;

    // 6. Spring-Damper Wind & Inertia lag for Hair Tail, Shemagh Drapes & Thobe Skirt Hem
    const float gust = 0.65f + 0.35f * std::sin(t * 1.7f) * std::cos(t * 0.9f);
    const float windZ = w * gust;
    const float lag1 = std::sin(t * omega - 0.65f) * motionAmp * bounce;
    const float lag2 = std::sin(t * omega - 1.35f) * motionAmp * bounce;
    const float crossGust = std::sin(t * 2.6f + 0.4f) * w * 7.5f * bounce;

    // Back lag pitch (positive X swings hanging tails backward away from forward run)
    const float runBack = (p.clipId == 2 ? 26.0f : (p.clipId == 1 ? 10.0f : 0.0f));
    dyn.hairTailMidDeg = {
        std::clamp(runBack * bounce + windZ * 14.0f + std::fabs(lag1) * 10.0f, -35.0f, 52.0f),
        std::clamp(crossGust * 0.8f - p.lookAtYawDeg * 0.25f, -35.0f, 35.0f),
        std::clamp(crossGust + lag1 * 12.0f, -35.0f, 35.0f),
    };
    dyn.hairTailTipDeg = {
        std::clamp(windZ * 18.0f + lag2 * 18.0f, -45.0f, 55.0f),
        0.0f,
        std::clamp(crossGust * 1.3f + lag2 * 16.0f, -45.0f, 45.0f),
    };
    dyn.drapeLeftDeg = {
        std::clamp(runBack * 0.65f + windZ * 12.0f + lag1 * 8.0f, -25.0f, 42.0f),
        0.0f,
        std::clamp(-5.0f + crossGust * 0.85f + lag1 * 6.0f, -28.0f, 22.0f),
    };
    dyn.drapeRightDeg = {
        std::clamp(runBack * 0.65f + windZ * 12.0f - lag1 * 8.0f, -25.0f, 42.0f),
        0.0f,
        std::clamp(5.0f + crossGust * 0.85f - lag1 * 6.0f, -22.0f, 28.0f),
    };
    dyn.skirtHemDeg = {
        std::clamp(runBack * 0.50f + windZ * 9.0f + lag1 * 12.0f, -24.0f, 34.0f),
        0.0f,
        std::clamp(crossGust * 0.55f + lag1 * 8.0f, -20.0f, 20.0f),
    };

    return dyn;
}

} // namespace rakan::character
