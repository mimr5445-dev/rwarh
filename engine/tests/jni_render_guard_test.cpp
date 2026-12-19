#include "../core/jni_render_guard.h"

#include <cassert>
#include <iostream>
#include <thread>

int main() {
    rakan::JniRenderGuard guard;
    const auto main_tid = std::this_thread::get_id();

    // 1. Unbound handle cannot render
    assert(!guard.can_render_on(main_tid));
    assert(!guard.bind_handle(0, main_tid));

    // 2. Bound handle allows rendering only on owning GL thread
    assert(guard.bind_handle(42u, main_tid));
    assert(guard.can_render_on(main_tid));

    bool other_thread_allowed = true;
    std::thread other([&]() { other_thread_allowed = guard.can_render_on(std::this_thread::get_id()); });
    other.join();
    assert(!other_thread_allowed);

    // 3. Destroy immediately blocks further render callbacks (no use-after-free)
    guard.begin_destroy();
    assert(!guard.is_active());
    assert(!guard.can_render_on(main_tid));

    std::cout << "JNI_RENDER_GUARD_TESTS_PASSED\n";
    return 0;
}
