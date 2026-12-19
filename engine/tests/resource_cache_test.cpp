#include "../core/resource_cache.h"

#include <cassert>
#include <iostream>

int main() {
    rakan::ResourceCache cache(1024);
    assert(cache.track("tex_a", 512));
    assert(cache.used_bytes() == 512);
    assert(!cache.track("tex_too_big", 600));
    assert(cache.track("tex_b", 512));
    assert(cache.entry_count() == 2);
    assert(cache.used_bytes() == 1024);

    assert(cache.release("tex_a"));
    assert(cache.used_bytes() == 512);

    cache.trim_all();
    assert(cache.used_bytes() == 0);
    assert(cache.entry_count() == 0);

    std::cout << "RESOURCE_CACHE_TESTS_PASSED\n";
    return 0;
}
