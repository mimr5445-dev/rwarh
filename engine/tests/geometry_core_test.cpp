#include "../character/geometry_core.h"

#include <cassert>
#include <iostream>

int main() {
    using namespace rakan::character;

    CharacterMesh mesh = buildBaseHumanoidMesh();
    assert(mesh.subMeshes.size() == 3);
    assert(mesh.subMeshes[0].name == "body");
    assert(mesh.subMeshes[1].name == "head");
    assert(mesh.subMeshes[2].name == "limbs");
    assert(mesh.triangleCount() == 72);
    assert(mesh.bounds.isValid());
    assert(mesh.bounds.min.y >= -0.001f && mesh.bounds.max.y > 1.69f);
    assert(mesh.memoryBytes() > 0);

    MeshValidationReport rep = mesh.validate();
    assert(rep.valid);
    assert(rep.invalidIndexCount == 0);
    assert(rep.nonFiniteVertexCount == 0);
    assert(rep.nonUnitNormalCount == 0);
    assert(rep.degenerateTriCount == 0);

    // Corrupt index detection
    mesh.indices[0] = 99999;
    MeshValidationReport bad = mesh.validate();
    assert(!bad.valid);
    assert(bad.invalidIndexCount == 1);

    std::cout << "GEOMETRY_CORE_TESTS_PASSED\n";
    return 0;
}
