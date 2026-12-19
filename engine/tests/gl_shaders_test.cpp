#include "../renderer/gl_shaders.h"

#include <cassert>
#include <iostream>

int main() {
    assert(rakan::kBasicVertexShaderES300.find("#version 300 es") != std::string_view::npos);
    assert(rakan::kBasicVertexShaderES300.find("uMVP") != std::string_view::npos);
    assert(rakan::kBasicVertexShaderES300.find("gl_Position") != std::string_view::npos);

    assert(rakan::kBasicFragmentShaderES300.find("#version 300 es") != std::string_view::npos);
    assert(rakan::kBasicFragmentShaderES300.find("fragColor") != std::string_view::npos);
    assert(rakan::kBasicFragmentShaderES300.find("uLightDir") != std::string_view::npos);

    std::cout << "GL_SHADERS_TESTS_PASSED\n";
    return 0;
}
