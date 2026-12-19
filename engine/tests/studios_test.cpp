#include "../studios/studio_profile.h"

#include <cassert>
#include <iostream>

int main() {
    assert(rakan::kCoreStudios.size() == 7);

    const auto* battle = rakan::find_studio_profile("battle");
    assert(battle != nullptr && battle->id == rakan::StudioId::Battle);
    assert(battle->enable_physics && battle->enable_vfx);

    const auto* explainer = rakan::find_studio_profile("explainer");
    assert(explainer != nullptr && explainer->default_quality == rakan::QualityTier::Eco);

    const auto* free_s = rakan::find_studio_profile("free");
    assert(free_s != nullptr && free_s->id == rakan::StudioId::Free);

    assert(rakan::find_studio_profile("unknown") == nullptr);

    std::cout << "STUDIOS_TESTS_PASSED\n";
    return 0;
}
