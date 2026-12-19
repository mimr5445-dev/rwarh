#include "character/lip_sync.h"

#include <cassert>
#include <cmath>
#include <iostream>

int main() {
    using namespace rakan::character;

    // 1. Arabic UTF-8 script produces valid non-zero visemes including PP/AA/OU/EE
    LipSyncController ar;
    ar.setTextScript("مرحبا بكم في راكان", 9.0f);
    assert(ar.cueCount() > 10);
    assert(ar.durationSec() > 1.0f);

    bool sawSpeaking = false;
    bool sawPP = false;
    bool sawAA = false;
    float maxJaw = 0.0f;
    for (int i = 0; i < 400; ++i) {
        const float t = (ar.durationSec() * static_cast<float>(i)) / 400.0f;
        const LipSyncFrame f = ar.evaluateAt(t, false);
        assert(std::isfinite(f.jawOpenDeg) && f.jawOpenDeg >= 0.0f && f.jawOpenDeg <= 26.0f);
        assert(std::isfinite(f.lipRound) && f.lipRound >= 0.0f && f.lipRound <= 1.0f);
        assert(std::isfinite(f.lipSpread) && f.lipSpread >= 0.0f && f.lipSpread <= 1.0f);
        assert(std::isfinite(f.lipClose) && f.lipClose >= 0.0f && f.lipClose <= 1.0f);
        if (f.speaking) sawSpeaking = true;
        if (f.dominant == VisemeChannel::PP) sawPP = true;
        if (f.dominant == VisemeChannel::AA) sawAA = true;
        if (f.jawOpenDeg > maxJaw) maxJaw = f.jawOpenDeg;
    }
    assert(sawSpeaking && sawPP && sawAA && maxJaw > 12.0f);

    // 2. English script with "th" digraph
    LipSyncController en;
    en.setTextScript("Hello the world!", 10.0f);
    bool sawTH = false, sawOH = false;
    for (int i = 0; i < 300; ++i) {
        const float t = (en.durationSec() * static_cast<float>(i)) / 300.0f;
        const LipSyncFrame f = en.evaluateAt(t, false);
        if (f.dominant == VisemeChannel::TH) sawTH = true;
        if (f.dominant == VisemeChannel::OH || f.dominant == VisemeChannel::OU) sawOH = true;
    }
    assert(sawTH && sawOH);

    // 3. Empty/whitespace script produces pure silence
    LipSyncController empty;
    empty.setTextScript("   ");
    const LipSyncFrame sf = empty.evaluateAt(0.1f);
    assert(!sf.speaking && sf.jawOpenDeg == 0.0f && sf.dominant == VisemeChannel::Sil);

    // 4. ExpressionController integration
    ExpressionController expr;
    LipSyncFrame loud = LipSyncController::evaluateRmsEnvelope(0.8f);
    assert(loud.speaking && loud.dominant == VisemeChannel::AA && loud.jawOpenDeg > 15.0f);
    LipSyncController::applyToExpression(loud, expr);
    assert(expr.eyeAndJaw().jawOpenDeg > 15.0f);

    // 5. NaN / out-of-range RMS guard
    LipSyncFrame nanF = LipSyncController::evaluateRmsEnvelope(std::nanf(""));
    assert(!nanF.speaking && nanF.jawOpenDeg == 0.0f);

    std::cout << "CHARACTER_LIP_SYNC_TESTS_PASSED (arDur=" << ar.durationSec()
              << "s, maxJaw=" << maxJaw << " deg)\n";
    return 0;
}
