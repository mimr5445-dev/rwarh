#include "../character/glb_character_bridge.h"
#include "../character/rkc_container.h"

#include <cassert>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <iostream>

int main() {
    using namespace rakan::character;

    // 1. RFC 6234 SHA-256 test vectors
    assert(Sha256::hashString("") == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    assert(Sha256::hashString("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

    // 2. Compact mesh encoding vs GLB 2.0 roundtrip size/precision comparison
    CharacterMesh base = buildBaseHumanoidMesh();
    std::vector<uint8_t> compact;
    auto t0 = std::chrono::steady_clock::now();
    encodeCompactMesh(base, compact);
    CharacterMesh decoded;
    assert(decodeCompactMesh(compact, decoded));
    auto t1 = std::chrono::steady_clock::now();
    assert(decoded.vertices.size() == base.vertices.size());
    assert(decoded.indices.size() == base.indices.size());
    for (size_t i = 0; i < base.vertices.size(); ++i) {
        assert(std::fabs(decoded.vertices[i].position.x - base.vertices[i].position.x) < 0.001f);
        assert(std::fabs(decoded.vertices[i].position.y - base.vertices[i].position.y) < 0.001f);
        assert(std::fabs(decoded.vertices[i].position.z - base.vertices[i].position.z) < 0.001f);
    }

    // GLB export/import roundtrip validated by existing GlbParser/GlbValidator
    std::vector<uint8_t> glb;
    assert(exportMeshToGlb(base, glb));
    CharacterMesh glbBack;
    rakan::GlbImportReport report;
    assert(importMeshFromGlb(glb,
                             static_cast<uint32_t>(base.vertices.size()),
                             static_cast<uint32_t>(base.indices.size()),
                             glbBack,
                             &report));
    assert(report.ok());
    assert(glbBack.vertices.size() == base.vertices.size());
    assert(compact.size() < glb.size()); // Quantized RKC blob beats full uncompressed GLB

    // 3. Content-addressed dedup + atomic save + corruption rollback on disk
    const std::filesystem::path tmpDir = std::filesystem::temp_directory_path() / "rakan_rkc_test_store";
    std::error_code ec;
    std::filesystem::remove_all(tmpDir, ec);
    {
        RkcLibraryStore store(tmpDir);
        bool dedup1 = false, dedup2 = false;
        const std::string h1 = store.putBlob(compact, &dedup1);
        const std::string h2 = store.putBlob(compact, &dedup2);
        assert(!h1.empty() && h1 == h2);
        assert(!dedup1 && dedup2);
        assert(store.blobCount() == 1);

        RkcManifest m1;
        m1.characterId = "hero_01";
        m1.displayName = "Hero v1";
        m1.assetHashes = {h1};
        assert(store.saveManifestAtomic(m1));

        // Save revision 2 so .bak holds valid v1
        RkcManifest m2 = m1;
        m2.displayName = "Hero v2";
        assert(store.saveManifestAtomic(m2));

        // Corrupt primary manifest and verify automatic rollback to .bak
        std::FILE* f = std::fopen(store.manifestPath("hero_01").string().c_str(), "wb");
        assert(f != nullptr);
        const char* garbage = "CORRUPTED_DATA";
        std::fwrite(garbage, 1, 14, f);
        std::fclose(f);

        RkcManifest loaded;
        bool recovered = false;
        assert(store.loadManifestWithRollback("hero_01", loaded, &recovered));
        assert(recovered);
        assert(loaded.displayName == "Hero v1");
        assert(loaded.isEngineCompatible(kRkcCurrentEngineMajor));

        // Reload blob & verify integrity
        std::vector<uint8_t> loadedBlob;
        assert(store.getBlob(h1, loadedBlob));
        assert(loadedBlob.size() == compact.size());

        // Legacy v0 schema migration
        RkcManifest legacy;
        legacy.schemaVersion = 0;
        legacy.minEngineMajor = 0;
        legacy.maxEngineMajor = 0;
        assert(migrateRkcManifest(legacy));
        assert(legacy.schemaVersion == kCharacterSchemaVersion);
        assert(legacy.isEngineCompatible());
    }
    std::filesystem::remove_all(tmpDir, ec);

    const auto us = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();
    std::cout << "CHARACTER_RKC_TESTS_PASSED (compact=" << compact.size()
              << "B vs GLB=" << glb.size() << "B, roundtrip=" << us << " us)\n";
    return 0;
}
