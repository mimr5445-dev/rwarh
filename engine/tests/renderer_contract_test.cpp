#include "../renderer/renderer_contract.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::RendererContract r;
    assert(!r.can_render());
    assert(!r.render_frame());

    r.on_context_created();
    r.on_surface_resized(1080, 1920);
    assert(r.can_render());
    assert(r.render_frame());
    assert(r.frames_rendered() == 1);
    assert(r.context_generation() == 1);

    // Context loss immediately blocks rendering (no silent fallback)
    r.on_context_lost();
    assert(!r.can_render());
    assert(!r.render_frame());

    // Context restore increments generation and allows rendering again
    r.on_context_created();
    assert(r.context_generation() == 2);
    assert(r.render_frame());
    assert(r.frames_rendered() == 2);

    std::cout << "RENDERER_CONTRACT_TESTS_PASSED\n";
    return 0;
}
