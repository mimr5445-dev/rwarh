#include <cassert>
#include <cstdio>
#include <vector>

#include "../core/av_sync_verifier.h"

int main() {
    assert(rakan::AvSyncVerifier::check_monotonic_non_negative({0, 33333, 66666, 100000}));
    assert(!rakan::AvSyncVerifier::check_monotonic_non_negative({-10, 0, 33333}));
    assert(!rakan::AvSyncVerifier::check_monotonic_non_negative({0, 33333, 33333}));

    assert(rakan::AvSyncVerifier::check_av_duration_sync(60000000, 60020000));
    assert(!rakan::AvSyncVerifier::check_av_duration_sync(60000000, 60100000));

    std::printf("AV_SYNC_VERIFIER_TESTS_PASSED\n");
    return 0;
}
