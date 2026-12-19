#pragma once

#include <cstdint>

namespace rakan {

/**
 * Pure C++20 contract tracking GLES 3.0 context & GPU resource lifecycle.
 * Prevents silent draw success when context/surface/resources are invalid.
 */
class RendererContract {
public:
    void on_context_created() {
        has_context_ = true;
        resources_ready_ = true;
        ++context_generation_;
    }

    void on_context_lost() {
        has_context_ = false;
        resources_ready_ = false;
    }

    void on_surface_resized(int width, int height) {
        if (width > 0 && height > 0) {
            width_ = width;
            height_ = height;
        }
    }

    bool can_render() const {
        return has_context_ && resources_ready_ && width_ > 0 && height_ > 0;
    }

    bool render_frame() {
        if (!can_render()) return false;
        ++frames_rendered_;
        return true;
    }

    uint64_t context_generation() const { return context_generation_; }
    uint64_t frames_rendered() const { return frames_rendered_; }

private:
    bool has_context_ = false;
    bool resources_ready_ = false;
    int width_ = 0;
    int height_ = 0;
    uint64_t context_generation_ = 0;
    uint64_t frames_rendered_ = 0;
};

}  // namespace rakan
