#include "../renderer/mesh_primitives.h"

#include <cassert>
#include <iostream>

int main() {
    assert(rakan::kUnitCubeVertices.size() == 24);
    assert(rakan::kUnitCubeIndices.size() == 36);
    for (uint16_t idx : rakan::kUnitCubeIndices) {
        assert(idx < rakan::kUnitCubeVertices.size());
    }
    std::cout << "MESH_PRIMITIVES_TESTS_PASSED\n";
    return 0;
}
