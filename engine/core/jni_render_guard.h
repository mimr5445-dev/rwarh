#pragma once

#include <cstdint>
#include <thread>

namespace rakan {

/**
 * Enforces GL-thread ownership and valid native handle lifecycle across
 * JNI render calls, preventing use-after-free and UI-thread GL calls.
 */
class JniRenderGuard {
public:
    bool bind_handle(uint64_t handle, std::thread::id gl_thread) {
        if (handle == 0) return false;
        handle_ = handle;
        gl_thread_ = gl_thread;
        active_ = true;
        return true;
    }

    bool can_render_on(std::thread::id caller_thread) const {
        return active_ && handle_ != 0 && caller_thread == gl_thread_;
    }

    void begin_destroy() {
        active_ = false;
        handle_ = 0;
    }

    bool is_active() const { return active_; }

private:
    uint64_t handle_ = 0;
    std::thread::id gl_thread_{};
    bool active_ = false;
};

}  // namespace rakan
