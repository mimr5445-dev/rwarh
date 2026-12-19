#pragma once

#include "facial_rig.h"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace rakan::character {

struct VisemeCue {
    VisemeChannel channel = VisemeChannel::Sil;
    float startSec = 0.0f;
    float endSec = 0.0f;
    float peakWeight = 1.0f;
};

struct LipSyncFrame {
    VisemeChannel dominant = VisemeChannel::Sil;
    float jawOpenDeg = 0.0f;  // [0..26]
    float lipRound = 0.0f;    // [0..1]
    float lipSpread = 0.0f;   // [0..1]
    float lipClose = 0.0f;    // [0..1]
    bool speaking = false;
    VisemeState visemes;
};

inline const char* visemeName(VisemeChannel ch) {
    switch (ch) {
        case VisemeChannel::Sil: return "Sil";
        case VisemeChannel::PP:  return "PP";
        case VisemeChannel::FF:  return "FF";
        case VisemeChannel::TH:  return "TH";
        case VisemeChannel::DD:  return "DD";
        case VisemeChannel::KK:  return "KK";
        case VisemeChannel::CH:  return "CH";
        case VisemeChannel::SS:  return "SS";
        case VisemeChannel::NN:  return "NN";
        case VisemeChannel::RR:  return "RR";
        case VisemeChannel::AA:  return "AA";
        case VisemeChannel::EE:  return "EE";
        case VisemeChannel::IH:  return "IH";
        case VisemeChannel::OH:  return "OH";
        case VisemeChannel::OU:  return "OU";
        default:                 return "Sil";
    }
}

inline VisemeChannel mapCodepointToViseme(uint32_t cp) {
    // Whitespace & punctuation -> silence
    if (cp <= 0x20 || cp == ',' || cp == '.' || cp == '!' || cp == '?' ||
        cp == ';' || cp == ':' || cp == '-' || cp == 0x060C || cp == 0x061B || cp == 0x061F) {
        return VisemeChannel::Sil;
    }

    // Arabic Unicode block (U+0621..U+064A) & diacritics
    switch (cp) {
        case 0x0628: case 0x0645:                                       return VisemeChannel::PP; // ب م
        case 0x0641:                                                    return VisemeChannel::FF; // ف
        case 0x062B: case 0x0630: case 0x0638:                          return VisemeChannel::TH; // ث ذ ظ
        case 0x062A: case 0x062F: case 0x0637: case 0x0636: case 0x0629:return VisemeChannel::DD; // ت د ط ض ة
        case 0x0643: case 0x0642: case 0x062E: case 0x063A:             return VisemeChannel::KK; // ك ق خ غ
        case 0x062C: case 0x0634:                                       return VisemeChannel::CH; // ج ش
        case 0x0633: case 0x0635: case 0x0632:                          return VisemeChannel::SS; // س ص ز
        case 0x0646: case 0x0644:                                       return VisemeChannel::NN; // ن ل
        case 0x0631:                                                    return VisemeChannel::RR; // ر
        case 0x0627: case 0x0622: case 0x0623: case 0x0625: case 0x0621:
        case 0x0639: case 0x062D: case 0x0647: case 0x064E:             return VisemeChannel::AA; // ا آ أ إ ء ع ح ه فتحه
        case 0x064A: case 0x0649: case 0x0626: case 0x0650:             return VisemeChannel::EE; // ي ى ئ كسره
        case 0x0648: case 0x0624: case 0x064F:                          return VisemeChannel::OU; // و ؤ ضمه
        case 0x064B: case 0x064C: case 0x064D: case 0x0651: case 0x0652:return VisemeChannel::Sil; // تنوين/شدة/سكون
        default: break;
    }

    // ASCII / Latin mapping
    if (cp < 128) {
        const char c = static_cast<char>(std::tolower(static_cast<unsigned char>(cp)));
        switch (c) {
            case 'p': case 'b': case 'm': return VisemeChannel::PP;
            case 'f': case 'v':           return VisemeChannel::FF;
            case 't': case 'd':           return VisemeChannel::DD;
            case 'k': case 'g': case 'q': return VisemeChannel::KK;
            case 'j':                     return VisemeChannel::CH;
            case 's': case 'z': case 'c': case 'x': return VisemeChannel::SS;
            case 'n': case 'l':           return VisemeChannel::NN;
            case 'r':                     return VisemeChannel::RR;
            case 'a': case 'h':           return VisemeChannel::AA;
            case 'e': case 'y':           return VisemeChannel::EE;
            case 'i':                     return VisemeChannel::IH;
            case 'o':                     return VisemeChannel::OH;
            case 'u': case 'w':           return VisemeChannel::OU;
            default:                      return VisemeChannel::Sil;
        }
    }
    return VisemeChannel::AA;
}

inline std::vector<uint32_t> decodeUtf8(const std::string& s) {
    std::vector<uint32_t> out;
    out.reserve(s.size());
    size_t i = 0;
    while (i < s.size()) {
        const uint8_t b0 = static_cast<uint8_t>(s[i]);
        if (b0 < 0x80) {
            out.push_back(b0);
            i += 1;
        } else if ((b0 & 0xE0) == 0xC0 && i + 1 < s.size()) {
            const uint8_t b1 = static_cast<uint8_t>(s[i + 1]);
            out.push_back(((b0 & 0x1Fu) << 6) | (b1 & 0x3Fu));
            i += 2;
        } else if ((b0 & 0xF0) == 0xE0 && i + 2 < s.size()) {
            const uint8_t b1 = static_cast<uint8_t>(s[i + 1]);
            const uint8_t b2 = static_cast<uint8_t>(s[i + 2]);
            out.push_back(((b0 & 0x0Fu) << 12) | ((b1 & 0x3Fu) << 6) | (b2 & 0x3Fu));
            i += 3;
        } else if ((b0 & 0xF8) == 0xF0 && i + 3 < s.size()) {
            const uint8_t b1 = static_cast<uint8_t>(s[i + 1]);
            const uint8_t b2 = static_cast<uint8_t>(s[i + 2]);
            const uint8_t b3 = static_cast<uint8_t>(s[i + 3]);
            out.push_back(((b0 & 0x07u) << 18) | ((b1 & 0x3Fu) << 12) | ((b2 & 0x3Fu) << 6) | (b3 & 0x3Fu));
            i += 4;
        } else {
            i += 1; // skip malformed byte safely
        }
    }
    return out;
}

inline void visemeArticulation(VisemeChannel ch,
                               float& jawDeg,
                               float& round,
                               float& spread,
                               float& close) {
    jawDeg = 0.0f; round = 0.0f; spread = 0.0f; close = 0.0f;
    switch (ch) {
        case VisemeChannel::Sil: break;
        case VisemeChannel::PP:  jawDeg = 1.5f;  close = 0.95f; break;
        case VisemeChannel::FF:  jawDeg = 4.0f;  close = 0.55f; spread = 0.25f; break;
        case VisemeChannel::TH:  jawDeg = 7.0f;  spread = 0.30f; break;
        case VisemeChannel::DD:  jawDeg = 8.5f;  spread = 0.35f; break;
        case VisemeChannel::KK:  jawDeg = 11.0f; break;
        case VisemeChannel::CH:  jawDeg = 8.0f;  round = 0.45f; break;
        case VisemeChannel::SS:  jawDeg = 4.5f;  spread = 0.65f; break;
        case VisemeChannel::NN:  jawDeg = 7.5f;  spread = 0.20f; break;
        case VisemeChannel::RR:  jawDeg = 8.0f;  round = 0.30f; break;
        case VisemeChannel::AA:  jawDeg = 22.0f; spread = 0.15f; break;
        case VisemeChannel::EE:  jawDeg = 11.0f; spread = 0.85f; break;
        case VisemeChannel::IH:  jawDeg = 9.0f;  spread = 0.55f; break;
        case VisemeChannel::OH:  jawDeg = 16.5f; round = 0.78f; break;
        case VisemeChannel::OU:  jawDeg = 10.5f; round = 0.95f; break;
        default: break;
    }
}

/**
 * Deterministic Lip-Sync controller built directly on top of MIM-221's VisemeChannel contract.
 * Supports Arabic & Latin UTF-8 dialogue scripts as well as live RMS energy envelopes.
 */
class LipSyncController {
public:
    void setTextScript(const std::string& utf8Text, float charsPerSec = 9.5f) {
        cues_.clear();
        const float rate = std::clamp(std::isfinite(charsPerSec) ? charsPerSec : 9.5f, 2.0f, 20.0f);
        const float baseDur = 1.0f / rate;
        const auto cps = decodeUtf8(utf8Text);
        float t = 0.0f;
        for (size_t i = 0; i < cps.size(); ++i) {
            const uint32_t cp = cps[i];
            VisemeChannel ch = mapCodepointToViseme(cp);
            // Digraph handling: English "th"
            if ((cp == 't' || cp == 'T') && i + 1 < cps.size() && (cps[i + 1] == 'h' || cps[i + 1] == 'H')) {
                ch = VisemeChannel::TH;
                i += 1;
            }
            const float dur = (ch == VisemeChannel::Sil) ? baseDur * 0.72f :
                              (ch == VisemeChannel::AA || ch == VisemeChannel::OH ||
                               ch == VisemeChannel::EE || ch == VisemeChannel::OU) ? baseDur * 1.25f :
                              baseDur * 0.95f;
            const float peak = (ch == VisemeChannel::Sil) ? 0.0f : 0.92f;
            cues_.push_back(VisemeCue{ch, t, t + dur, peak});
            t += dur;
        }
        durationSec_ = t;
    }

    float durationSec() const { return durationSec_; }
    size_t cueCount() const { return cues_.size(); }

    LipSyncFrame evaluateAt(float timeSec, bool loop = false) const {
        LipSyncFrame f;
        if (cues_.empty() || durationSec_ <= 0.0f || !std::isfinite(timeSec)) return f;

        float t = timeSec;
        if (loop) {
            t = std::fmod(std::max(0.0f, t), durationSec_ + 0.35f);
        } else if (t < 0.0f || t >= durationSec_) {
            return f;
        }
        if (t >= durationSec_) return f;

        // Smooth bell envelope within active cue + brief cross-blend with adjacent cues
        float totalJaw = 0.0f, totalRound = 0.0f, totalSpread = 0.0f, totalClose = 0.0f;
        float bestW = 0.0f;
        for (const auto& cue : cues_) {
            const float mid = 0.5f * (cue.startSec + cue.endSec);
            const float half = std::max(0.015f, 0.5f * (cue.endSec - cue.startSec));
            const float dist = std::fabs(t - mid);
            if (dist > half * 1.45f) continue;
            const float u = 1.0f - dist / (half * 1.45f);
            const float smooth = u * u * (3.0f - 2.0f * u) * cue.peakWeight;
            if (smooth <= 0.001f || cue.channel == VisemeChannel::Sil) continue;

            f.visemes.setWeight(cue.channel, std::max(f.visemes.weights[static_cast<size_t>(cue.channel)], smooth));
            float j = 0.0f, r = 0.0f, sp = 0.0f, cl = 0.0f;
            visemeArticulation(cue.channel, j, r, sp, cl);
            totalJaw += j * smooth;
            totalRound += r * smooth;
            totalSpread += sp * smooth;
            totalClose += cl * smooth;
            if (smooth > bestW) {
                bestW = smooth;
                f.dominant = cue.channel;
            }
        }

        const float norm = std::max(1.0f, f.visemes.totalWeight());
        f.jawOpenDeg = std::clamp(totalJaw / norm, 0.0f, 26.0f);
        f.lipRound = std::clamp(totalRound / norm, 0.0f, 1.0f);
        f.lipSpread = std::clamp(totalSpread / norm, 0.0f, 1.0f);
        f.lipClose = std::clamp(totalClose / norm, 0.0f, 1.0f);
        f.speaking = bestW > 0.08f;
        return f;
    }

    static void applyToExpression(const LipSyncFrame& frame, ExpressionController& ctrl) {
        EyeAndJawState ej = ctrl.eyeAndJaw();
        ej.jawOpenDeg = std::max(ej.jawOpenDeg, frame.jawOpenDeg);
        ctrl.setEyeAndJaw(ej);
        ctrl.setWeight("expr.jaw_open", std::max(ctrl.getRawWeight("expr.jaw_open"), frame.jawOpenDeg / 26.0f));
    }

    static LipSyncFrame evaluateRmsEnvelope(float rms01) {
        LipSyncFrame f;
        const float e = std::isfinite(rms01) ? std::clamp(rms01, 0.0f, 1.0f) : 0.0f;
        if (e < 0.05f) return f;
        f.speaking = true;
        f.jawOpenDeg = e * 22.0f;
        f.dominant = (e > 0.55f) ? VisemeChannel::AA : (e > 0.28f ? VisemeChannel::OH : VisemeChannel::EE);
        f.visemes.setWeight(f.dominant, e);
        return f;
    }

private:
    std::vector<VisemeCue> cues_;
    float durationSec_ = 0.0f;
};

} // namespace rakan::character
