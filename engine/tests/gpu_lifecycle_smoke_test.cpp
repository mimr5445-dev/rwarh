#include "../core/engine_runtime.h"
#include "../core/jni_render_guard.h"
#include "../renderer/renderer_contract.h"

#include <cassert>
#include <iostream>
#include <thread>

int main() {
    rakan::EngineRuntime runtime;
    rakan::RendererContract renderer;
    rakan::JniRenderGuard guard;
    const auto gl_tid = std::this_thread::get_id();

    // Simulate 5 repeated viewport open / resize / pause / resume / context-loss / destroy cycles
    for (int cycle = 1; cycle <= 5; ++cycle) {
        assert(guard.bind_handle(static_cast<uint64_t>(cycle), gl_tid));
        renderer.on_context_created();
        renderer.on_surface_resized(1080, 2400);
        assert(guard.can_render_on(gl_tid));
        assert(renderer.render_frame());

        // Rotation / resize keeps context alive
        renderer.on_surface_resized(2400, 1080);
        assert(renderer.can_render());
        assert(renderer.render_frame());

        // Background pause stops simulation time
        runtime.pause();
        const double t_before = runtime.sim_time();
        assert(runtime.step(5.0) == 0);
        assert(runtime.sim_time() == t_before);
        runtime.resume();

        // EGL context loss blocks rendering until recreated
        renderer.on_context_lost();
        assert(!renderer.render_frame());

        // Clean destroy before next cycle
        guard.begin_destroy();
        assert(!guard.can_render_on(gl_tid));
    }

    assert(renderer.context_generation() == 5);
    assert(renderer.frames_rendered() == 10);

    std::cout << "GPU_LIFECYCLE_SMOKE_PASSED\n";
    return 0;
}
