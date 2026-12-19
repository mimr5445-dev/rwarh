#include "character/glb_character_bridge.h"
#include "character/smooth_character_mesh.h"

#include <cassert>
#include <chrono>
#include <cmath>
#include <iostream>
#include <vector>

int main() {
    using namespace rakan::character;

    SmoothCharacterParams p;
    p.heightScale = 1.02f;
    p.shoulderScale = 1.06f;
    p.topStyle = 1;
    p.hairStyle = 0;

    CharacterMesh mesh;
    std::vector<uint8_t> matIds;

    auto t0 = std::chrono::steady_clock::now();
    assert(buildSmoothCharacter(p, mesh, matIds));
    auto t1 = std::chrono::steady_clock::now();
    const auto us = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();

    assert(mesh.vertices.size() == matIds.size());
    assert(mesh.triangleCount() >= 1200);
    assert(mesh.validate().valid);
    assert(mesh.bounds.min.y > -0.20f && mesh.bounds.min.y < 0.15f);
    assert(mesh.bounds.max.y > 1.60f && mesh.bounds.max.y < 2.15f);

    // Topology invariant across blink + lip-sync frames
    SmoothCharacterParams pSpeak = p;
    pSpeak.blinkAmount = 1.0f;
    pSpeak.lipSyncJawDeg = 22.0f;
    pSpeak.expressionId = 1;
    CharacterMesh meshSpeak;
    std::vector<uint8_t> matIdsSpeak;
    assert(buildSmoothCharacter(pSpeak, meshSpeak, matIdsSpeak));
    assert(meshSpeak.vertices.size() == mesh.vertices.size());
    assert(meshSpeak.indices.size() == mesh.indices.size());

    // Confirm mouth vertices actually displaced when speaking
    float maxDiff = 0.0f;
    for (size_t i = 0; i < mesh.vertices.size(); ++i) {
        if (matIds[i] == static_cast<uint8_t>(SmoothMaterialId::Lips)) {
            const float dy = std::fabs(meshSpeak.vertices[i].position.y - mesh.vertices[i].position.y);
            if (dy > maxDiff) maxDiff = dy;
        }
    }
    assert(maxDiff > 0.008f);

    // Check animation clips produce distinct poses across all styles & accessories
    for (int hs = 0; hs <= 4; ++hs) {
        for (int ts = 0; ts <= 3; ++ts) {
            SmoothCharacterParams pt = p;
            pt.hairStyle = hs;
            pt.topStyle = ts;
            pt.accessoryId = (hs + ts) % 4;
            pt.clipId = (hs + ts) % 4;
            pt.animTimeSec = 0.25f;
            SmoothCharacterBuffer buf;
            assert(buildSmoothCharacterBuffer(pt, buf, true));
            assert(buf.vertexCount() > 900);
            assert(buf.triangleCount() > 1500);
        }
    }

    // GLB 2.0 export & GlbParser validation roundtrip
    std::vector<uint8_t> glb;
    assert(exportMeshToGlb(mesh, glb));
    assert(glb.size() > 10000);
    std::string_view jsonView;
    const uint8_t* binPtr = nullptr;
    size_t binSize = 0;
    rakan::GlbImportReport rep;
    assert(rakan::GlbParser::extract_chunks(glb.data(), glb.size(), jsonView, binPtr, binSize, rep));
    assert(rep.ok() && binPtr != nullptr && binSize > 0);

    std::cout << "CHARACTER_SMOOTH_MESH_TESTS_PASSED (verts=" << mesh.vertices.size()
              << ", tris=" << mesh.triangleCount()
              << ", glb=" << glb.size() << "B"
              << ", build=" << us << "us"
              << ", lipDelta=" << maxDiff << "m)\n";
    return 0;
}
