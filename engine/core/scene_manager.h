#pragma once

#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

namespace rakan {

struct Vec3 {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

struct Transform {
    Vec3 position{0.0f, 0.0f, 0.0f};
    Vec3 rotation_euler{0.0f, 0.0f, 0.0f};
    Vec3 scale{1.0f, 1.0f, 1.0f};
};

using EntityId = uint64_t;

struct Entity {
    EntityId id = 0;
    std::string name;
    Transform transform;
    bool active = true;
};

class SceneManager {
public:
    EntityId create_entity(const std::string& name) {
        const EntityId id = next_id_++;
        Entity entity;
        entity.id = id;
        entity.name = name;
        entities_.emplace(id, std::move(entity));
        return id;
    }

    Entity* find_entity(EntityId id) {
        auto it = entities_.find(id);
        return it == entities_.end() ? nullptr : &it->second;
    }

    const Entity* find_entity(EntityId id) const {
        auto it = entities_.find(id);
        return it == entities_.end() ? nullptr : &it->second;
    }

    bool destroy_entity(EntityId id) {
        return entities_.erase(id) > 0;
    }

    std::size_t count() const {
        return entities_.size();
    }

    void clear() {
        entities_.clear();
    }

private:
    EntityId next_id_ = 1;
    std::unordered_map<EntityId, Entity> entities_;
};

}  // namespace rakan
