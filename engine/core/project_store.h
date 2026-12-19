#pragma once

#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>

namespace rakan {

struct LocalProject {
    std::string id;
    std::string name;
    std::string studio_key = "free";
    int32_t schema_version = 4;

    bool is_valid() const {
        return !id.empty() && !name.empty() && !studio_key.empty() &&
               (schema_version == 4 || schema_version == 5);
    }
};

/**
 * Simple offline local project store using atomic temp-file + rename writes.
 */
class ProjectStore {
public:
    static bool save_atomic(const std::string& path, const LocalProject& project) {
        if (path.empty() || !project.is_valid()) return false;
        const std::string tmp_path = path + ".tmp";
        {
            std::ofstream out(tmp_path, std::ios::out | std::ios::trunc);
            if (!out.is_open()) return false;
            out << "id=" << project.id << "\n";
            out << "name=" << project.name << "\n";
            out << "studio=" << project.studio_key << "\n";
            out << "schema=" << project.schema_version << "\n";
            out.flush();
            if (!out.good()) {
                std::remove(tmp_path.c_str());
                return false;
            }
        }
        return std::rename(tmp_path.c_str(), path.c_str()) == 0;
    }

    static bool load(const std::string& path, LocalProject& out_project) {
        std::ifstream in(path);
        if (!in.is_open()) return false;
        LocalProject p;
        std::string line;
        while (std::getline(in, line)) {
            const auto eq = line.find('=');
            if (eq == std::string::npos) continue;
            const std::string k = line.substr(0, eq);
            const std::string v = line.substr(eq + 1);
            if (k == "id") p.id = v;
            else if (k == "name") p.name = v;
            else if (k == "studio") p.studio_key = v;
            else if (k == "schema") {
                if (v == "4") p.schema_version = 4;
                else if (v == "5") p.schema_version = 5;
                else p.schema_version = -1;
            }
        }
        if (!p.is_valid()) return false;
        out_project = std::move(p);
        return true;
    }
};

}  // namespace rakan
