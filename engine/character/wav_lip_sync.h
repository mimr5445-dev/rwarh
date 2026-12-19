#pragma once

#include "lip_sync.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>

namespace rakan::character {

/**
 * Real-audio RIFF PCM WAV Lip Sync analyzer layered on top of LipSyncController / VisemeChannel.
 * Zero external deps, -fno-exceptions safe, validates chunk headers & bounds rigorously.
 */
struct WavLipSyncFrame {
    float rms = 0.0f;            // Normalized [0..1]
    float zcr = 0.0f;            // Zero-crossing rate proxy [0..1] (brightness / fricative cue)
    VisemeChannel dominant = VisemeChannel::Sil;
};

class WavLipSyncAnalyzer {
public:
    static constexpr size_t kMaxWavBytes = 24u * 1024u * 1024u;
    static constexpr uint32_t kWindowMs = 20u; // 50 Hz envelope

    void clear() {
        frames_.clear();
        sampleRate_ = 0;
        durationSec_ = 0.0f;
        peakRms_ = 0.0f;
    }

    bool loaded() const { return !frames_.empty() && durationSec_ > 0.0f; }
    size_t frameCount() const { return frames_.size(); }
    uint32_t sampleRate() const { return sampleRate_; }
    float durationSec() const { return durationSec_; }
    float peakRms() const { return peakRms_; }

    /**
     * Parses a RIFF PCM 16-bit (mono or stereo) or 8-bit unsigned WAV buffer in memory.
     * Safely handles extra metadata chunks (LIST, INFO, JUNK, fact).
     */
    bool loadWavBytes(const uint8_t* data, size_t size) {
        clear();
        if (!data || size < 44 || size > kMaxWavBytes) return false;
        if (std::memcmp(data, "RIFF", 4) != 0 || std::memcmp(data + 8, "WAVE", 4) != 0) {
            return false;
        }

        uint16_t audioFormat = 0;
        uint16_t numChannels = 0;
        uint32_t sampleRate = 0;
        uint16_t bitsPerSample = 0;
        const uint8_t* pcmData = nullptr;
        uint32_t pcmSize = 0;

        size_t pos = 12;
        while (pos + 8 <= size) {
            const char* id = reinterpret_cast<const char*>(data + pos);
            uint32_t chunkSize = readLeU32(data + pos + 4);
            pos += 8;
            if (pos + chunkSize > size) {
                // Clamp only if this is the final data chunk truncated slightly? No — reject corrupt WAV.
                return false;
            }
            if (std::memcmp(id, "fmt ", 4) == 0 && chunkSize >= 16) {
                audioFormat = readLeU16(data + pos + 0);
                numChannels = readLeU16(data + pos + 2);
                sampleRate = readLeU32(data + pos + 4);
                bitsPerSample = readLeU16(data + pos + 14);
            } else if (std::memcmp(id, "data", 4) == 0) {
                pcmData = data + pos;
                pcmSize = chunkSize;
            }
            pos += chunkSize + (chunkSize & 1u); // RIFF word alignment
        }

        if (audioFormat != 1 || (numChannels != 1 && numChannels != 2)) return false;
        if (sampleRate < 4000 || sampleRate > 192000) return false;
        if (bitsPerSample != 16 && bitsPerSample != 8) return false;
        if (!pcmData || pcmSize == 0) return false;

        const uint32_t bytesPerSample = bitsPerSample / 8u;
        const uint32_t frameStride = bytesPerSample * numChannels;
        const size_t totalSamples = pcmSize / frameStride;
        if (totalSamples == 0) return false;

        return analyzePcmRaw(pcmData, totalSamples, numChannels, bitsPerSample, sampleRate);
    }

    /**
     * Direct helper for PCM16 mono samples (useful for AudioTrack live playback & unit tests).
     */
    bool loadPcm16Mono(const int16_t* samples, size_t count, uint32_t sampleRate) {
        clear();
        if (!samples || count == 0 || sampleRate < 4000 || sampleRate > 192000) return false;
        return analyzePcmRaw(reinterpret_cast<const uint8_t*>(samples), count, 1, 16, sampleRate);
    }

    /**
     * Evaluates smooth LipSyncFrame at playback timestamp (seconds).
     * Returns RMS energy in LipSyncFrame::intensity [0..1] as well as jaw/round/spread/viseme.
     */
    LipSyncFrame evaluateAt(float timeSec, bool loop = false) const {
        if (!loaded() || !std::isfinite(timeSec)) return LipSyncFrame{};
        float t = timeSec;
        if (loop && durationSec_ > 0.0f) {
            t = std::fmod(std::max(0.0f, t), durationSec_);
        }
        if (t < 0.0f || t >= durationSec_) return LipSyncFrame{};

        const float winSec = static_cast<float>(kWindowMs) * 0.001f;
        const float fIdx = t / winSec;
        const size_t i0 = std::min(frames_.size() - 1, static_cast<size_t>(std::max(0.0f, fIdx)));
        const size_t i1 = std::min(frames_.size() - 1, i0 + 1);
        const float frac = std::clamp(fIdx - static_cast<float>(i0), 0.0f, 1.0f);

        const float rms = frames_[i0].rms * (1.0f - frac) + frames_[i1].rms * frac;
        const float zcr = frames_[i0].zcr * (1.0f - frac) + frames_[i1].zcr * frac;
        const VisemeChannel vis = classifyFrame(rms, zcr);

        LipSyncFrame out;
        out.dominant = vis;
        if (rms <= 0.04f) {
            out.speaking = false;
            return out;
        }
        out.speaking = true;

        float baseJaw = 0.0f, baseRound = 0.0f, baseSpread = 0.0f, baseClose = 0.0f;
        visemeArticulation(vis, baseJaw, baseRound, baseSpread, baseClose);

        // Scale articulation dynamically by real RMS energy so quiet words move gently
        const float gain = std::clamp((rms - 0.04f) / 0.72f, 0.0f, 1.0f);
        out.jawOpenDeg = std::clamp(baseJaw * (0.45f + 0.55f * gain), 0.0f, 26.0f);
        out.lipRound = std::clamp(baseRound * gain, 0.0f, 1.0f);
        out.lipSpread = std::clamp(baseSpread * gain, 0.0f, 1.0f);
        out.lipClose = std::clamp(baseClose, 0.0f, 1.0f);
        return out;
    }

    float rmsAt(float timeSec, bool loop = false) const {
        if (!loaded() || !std::isfinite(timeSec)) return 0.0f;
        float t = timeSec;
        if (loop && durationSec_ > 0.0f) t = std::fmod(std::max(0.0f, t), durationSec_);
        if (t < 0.0f || t >= durationSec_) return 0.0f;
        const float winSec = static_cast<float>(kWindowMs) * 0.001f;
        const size_t i = std::min(frames_.size() - 1, static_cast<size_t>(t / winSec));
        return frames_[i].rms;
    }

private:
    static uint16_t readLeU16(const uint8_t* p) {
        return static_cast<uint16_t>(p[0]) | (static_cast<uint16_t>(p[1]) << 8);
    }

    static uint32_t readLeU32(const uint8_t* p) {
        return static_cast<uint32_t>(p[0]) |
               (static_cast<uint32_t>(p[1]) << 8) |
               (static_cast<uint32_t>(p[2]) << 16) |
               (static_cast<uint32_t>(p[3]) << 24);
    }

    static VisemeChannel classifyFrame(float rms, float zcr) {
        if (rms <= 0.04f) return VisemeChannel::Sil;
        if (zcr > 0.28f) return (rms > 0.25f) ? VisemeChannel::SS : VisemeChannel::FF;
        if (rms > 0.60f) return VisemeChannel::AA;
        if (zcr > 0.14f) return VisemeChannel::EE;
        if (rms > 0.34f) return VisemeChannel::OH;
        return VisemeChannel::OU;
    }

    bool analyzePcmRaw(const uint8_t* pcmData, size_t totalSamples,
                       uint16_t numChannels, uint16_t bitsPerSample, uint32_t sampleRate) {
        sampleRate_ = sampleRate;
        durationSec_ = static_cast<float>(totalSamples) / static_cast<float>(sampleRate);
        const size_t winSamples = std::max<size_t>(1, (static_cast<size_t>(sampleRate) * kWindowMs) / 1000u);
        const uint32_t bytesPerSample = bitsPerSample / 8u;
        const uint32_t frameStride = bytesPerSample * numChannels;

        std::vector<float> rawRms;
        std::vector<float> rawZcr;
        rawRms.reserve((totalSamples + winSamples - 1) / winSamples);
        rawZcr.reserve(rawRms.capacity());

        float maxRms = 0.0f;
        for (size_t start = 0; start < totalSamples; start += winSamples) {
            const size_t end = std::min(totalSamples, start + winSamples);
            double sumSq = 0.0;
            size_t zc = 0;
            float prev = 0.0f;
            for (size_t i = start; i < end; ++i) {
                const uint8_t* ptr = pcmData + i * frameStride;
                float mono = 0.0f;
                for (uint16_t ch = 0; ch < numChannels; ++ch) {
                    const uint8_t* s = ptr + ch * bytesPerSample;
                    if (bitsPerSample == 16) {
                        const int16_t v = static_cast<int16_t>(readLeU16(s));
                        mono += static_cast<float>(v) / 32768.0f;
                    } else {
                        mono += (static_cast<float>(s[0]) - 128.0f) / 128.0f;
                    }
                }
                mono /= static_cast<float>(numChannels);
                sumSq += static_cast<double>(mono) * static_cast<double>(mono);
                if (i > start && ((prev >= 0.0f && mono < 0.0f) || (prev < 0.0f && mono >= 0.0f))) {
                    ++zc;
                }
                prev = mono;
            }
            const size_t count = std::max<size_t>(1, end - start);
            const float r = static_cast<float>(std::sqrt(sumSq / static_cast<double>(count)));
            const float z = static_cast<float>(zc) / static_cast<float>(count);
            rawRms.push_back(r);
            rawZcr.push_back(z);
            if (r > maxRms) maxRms = r;
        }

        peakRms_ = maxRms;
        // Normalize relative to peak only if audio isn't pure silence (noise floor guard 0.015)
        const float norm = (maxRms > 0.015f) ? maxRms : 1.0f;
        frames_.resize(rawRms.size());
        float smoothed = 0.0f;
        for (size_t i = 0; i < rawRms.size(); ++i) {
            const float target = std::clamp(rawRms[i] / norm, 0.0f, 1.0f);
            // Fast attack, smooth natural release
            const float k = (target > smoothed) ? 0.65f : 0.35f;
            smoothed = smoothed + (target - smoothed) * k;
            frames_[i].rms = smoothed;
            frames_[i].zcr = std::clamp(rawZcr[i], 0.0f, 1.0f);
            frames_[i].dominant = classifyFrame(smoothed, frames_[i].zcr);
        }
        return !frames_.empty();
    }

    std::vector<WavLipSyncFrame> frames_;
    uint32_t sampleRate_ = 0;
    float durationSec_ = 0.0f;
    float peakRms_ = 0.0f;
};

} // namespace rakan::character
