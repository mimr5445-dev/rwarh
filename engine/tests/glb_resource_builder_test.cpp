#include <cassert>
#include <cstdio>

#include "../assets/glb_resource_builder.h"

int main() {
    rakan::GlbResourceBuilder builder(1024);

    // 1. Reject bad topology & out-of-range index
    assert(builder.validate_mesh_indices(3, {0, 1}) == rakan::ResourceError::InvalidTopology);
    assert(builder.validate_mesh_indices(3, {0, 1, 3}) == rakan::ResourceError::IndexOutOfRange);
    assert(builder.validate_mesh_indices(3, {0, 1, 2}) == rakan::ResourceError::Ok);

    // 2. Reject oversized texture
    assert(builder.validate_texture({8192, 8192, 4}) == rakan::ResourceError::TextureTooLarge);
    assert(builder.validate_texture({512, 512, 4}) == rakan::ResourceError::Ok);

    // 3. Register meshes, trigger LRU eviction on budget pressure
    rakan::GlbMeshResource m1{"m1", 3, {0, 1, 2}, true, true, {}, 500, 0};
    rakan::GlbMeshResource m2{"m2", 3, {0, 1, 2}, true, true, {}, 500, 0};
    rakan::GlbMeshResource m3{"m3", 3, {0, 1, 2}, true, true, {}, 500, 0};
    assert(builder.register_mesh(m1) == rakan::ResourceError::Ok);
    assert(builder.register_mesh(m2) == rakan::ResourceError::Ok);
    assert(builder.count() == 2);
    assert(builder.register_mesh(m3) == rakan::ResourceError::Ok);
    assert(builder.count() == 2);
    assert(builder.used_bytes() == 1000);

    // 4. Trim memory & unload
    assert(builder.trim_memory(500) == 1);
    assert(builder.count() == 1);
    assert(builder.unload("m3"));
    assert(builder.used_bytes() == 0);

    std::printf("GLB_RESOURCE_BUILDER_TESTS_PASSED\n");
    return 0;
}
