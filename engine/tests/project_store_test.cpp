#include "../core/project_store.h"

#include <cassert>
#include <cstdio>
#include <iostream>

int main() {
    const std::string path = "/tmp/rakan_test_project.rws";
    std::remove(path.c_str());

    rakan::LocalProject p{"proj_001", "Desert Battle", "battle", 5};
    assert(p.is_valid());
    assert(rakan::ProjectStore::save_atomic(path, p));

    rakan::LocalProject loaded;
    assert(rakan::ProjectStore::load(path, loaded));
    assert(loaded.id == "proj_001");
    assert(loaded.name == "Desert Battle");
    assert(loaded.studio_key == "battle");
    assert(loaded.schema_version == 5);

    // Reject invalid schema version
    rakan::LocalProject bad{"proj_002", "Bad", "free", 99};
    assert(!rakan::ProjectStore::save_atomic(path, bad));

    std::remove(path.c_str());
    std::cout << "PROJECT_STORE_TESTS_PASSED\n";
    return 0;
}
