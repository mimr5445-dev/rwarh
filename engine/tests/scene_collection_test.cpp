#include <cassert>
#include <cstdio>

#include "../core/scene_collection.h"

int main() {
    rakan::SceneCollection col;
    assert(col.create("s1", "Intro", "cinema"));
    assert(!col.create("s1", "Dup", "cinema")); // duplicate ID rejected
    assert(col.has_unsaved_changes());

    col.mark_all_saved();
    assert(!col.has_unsaved_changes());

    assert(col.rename("s1", "Opening Shot"));
    assert(col.find("s1")->name == "Opening Shot");
    assert(col.has_unsaved_changes());

    assert(col.duplicate("s1", "s2"));
    assert(col.count() == 2);
    assert(col.remove("s1"));
    assert(col.count() == 1);
    assert(col.find("s1") == nullptr);

    std::printf("SCENE_COLLECTION_TESTS_PASSED\n");
    return 0;
}
