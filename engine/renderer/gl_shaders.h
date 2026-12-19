#pragma once

#include <string_view>

namespace rakan {

/**
 * Minimal OpenGL ES 3.0 vertex shader for unlit/basic-lit 3D geometry.
 */
inline constexpr std::string_view kBasicVertexShaderES300 = R"GLSL(#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;

uniform mat4 uMVP;

out vec3 vNormal;

void main() {
    vNormal = aNormal;
    gl_Position = uMVP * vec4(aPosition, 1.0);
}
)GLSL";

/**
 * Minimal OpenGL ES 3.0 fragment shader with simple directional shading.
 */
inline constexpr std::string_view kBasicFragmentShaderES300 = R"GLSL(#version 300 es
precision mediump float;

in vec3 vNormal;

uniform vec3 uBaseColor;
uniform vec3 uLightDir;

out vec4 fragColor;

void main() {
    vec3 n = normalize(vNormal);
    vec3 l = normalize(uLightDir);
    float diff = max(dot(n, l), 0.15);
    fragColor = vec4(uBaseColor * diff, 1.0);
}
)GLSL";

}  // namespace rakan
