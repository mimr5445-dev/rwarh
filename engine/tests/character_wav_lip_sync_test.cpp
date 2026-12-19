#include "character/wav_lip_sync.h"

#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <vector>

namespace {
void pushLe16(std::vector<uint8_t>& b, uint16_t v) {
    b.push_back(static_cast<uint8_t>(v & 0xFF));
    b.push_back(static_cast<uint8_t>((v >> 8) & 0xFF));
}
void pushLe32(std::vector<uint8_t>& b, uint32_t v) {
    b.push_back(static_cast<uint8_t>(v & 0xFF));
    b.push_back(static_cast<uint8_t>((v >> 8) & 0xFF));
    b.push_back(static_cast<uint8_t>((v >> 16) & 0xFF));
    b.push_back(static_cast<uint8_t>((v >> 24) & 0xFF));
}

std::vector<uint8_t> buildSyntheticWav(uint32_t sr) {
    // 0.2s silence -> 0.4s loud vowel 220Hz -> 0.2s silence -> 0.3s bright hiss/fricative
    const size_t total = static_cast<size_t>(sr * 1.1f);
    std::vector<int16_t> pcm(total, 0);
    for (size_t i = 0; i < total; ++i) {
        const float t = static_cast<float>(i) / static_cast<float>(sr);
        float s = 0.0f;
        if (t >= 0.2f && t < 0.6f) {
            s = 0.85f * std::sin(2.0f * 3.1415926f * 220.0f * t);
        } else if (t >= 0.8f && t < 1.05f) {
            // Alternating high-frequency signal mimicking /s/ fricative high ZCR
            s = ((i & 1u) ? 0.55f : -0.55f);
        }
        pcm[i] = static_cast<int16_t>(std::clamp(s, -1.0f, 1.0f) * 32000.0f);
    }

    std::vector<uint8_t> wav;
    const uint32_t dataBytes = static_cast<uint32_t>(pcm.size() * 2);
    wav.reserve(44 + dataBytes);
    wav.insert(wav.end(), {'R','I','F','F'});
    pushLe32(wav, 36 + dataBytes);
    wav.insert(wav.end(), {'W','A','V','E','f','m','t',' '});
    pushLe32(wav, 16);
    pushLe16(wav, 1);         // PCM
    pushLe16(wav, 1);         // Mono
    pushLe32(wav, sr);
    pushLe32(wav, sr * 2);    // byte rate
    pushLe16(wav, 2);         // block align
    pushLe16(wav, 16);        // bits per sample
    wav.insert(wav.end(), {'d','a','t','a'});
    pushLe32(wav, dataBytes);
    const auto* raw = reinterpret_cast<const uint8_t*>(pcm.data());
    wav.insert(wav.end(), raw, raw + dataBytes);
    return wav;
}
} // namespace

int main() {
    using namespace rakan::character;

    const auto wav = buildSyntheticWav(16000);
    WavLipSyncAnalyzer analyzer;
    assert(analyzer.loadWavBytes(wav.data(), wav.size()));
    assert(analyzer.loaded());
    assert(analyzer.sampleRate() == 16000);
    assert(analyzer.frameCount() >= 50);
    assert(std::fabs(analyzer.durationSec() - 1.1f) < 0.05f);

    // Silence segment
    const LipSyncFrame sil = analyzer.evaluateAt(0.05f);
    assert(!sil.speaking && sil.jawOpenDeg == 0.0f && sil.dominant == VisemeChannel::Sil);

    // Loud low-freq vowel segment -> open jaw (AA / OH)
    const LipSyncFrame vow = analyzer.evaluateAt(0.40f);
    assert(vow.speaking && vow.jawOpenDeg > 12.0f);
    assert(analyzer.rmsAt(0.40f) > 0.7f);

    // High-ZCR fricative segment -> SS / FV
    const LipSyncFrame sss = analyzer.evaluateAt(0.92f);
    assert(sss.speaking && (sss.dominant == VisemeChannel::SS || sss.dominant == VisemeChannel::FF));

    // Reject corrupt / truncated / non-RIFF buffers
    assert(!analyzer.loadWavBytes(nullptr, 0));
    const uint8_t bad[16] = {'N','O','P','E',0,0,0,0,0,0,0,0,0,0,0,0};
    assert(!analyzer.loadWavBytes(bad, sizeof(bad)));
    assert(!analyzer.loadWavBytes(wav.data(), wav.size() - 10));

    // NaN timestamp safety
    const LipSyncFrame nanF = analyzer.evaluateAt(std::nanf(""));
    assert(!nanF.speaking && nanF.jawOpenDeg == 0.0f);

    std::cout << "CHARACTER_WAV_LIP_SYNC_TESTS_PASSED (frames=" << analyzer.frameCount()
              << ", dur=" << analyzer.durationSec() << "s"
              << ", vowJaw=" << vow.jawOpenDeg
              << ", fricVis=" << static_cast<int>(sss.dominant) << ")\n";
    return 0;
}
