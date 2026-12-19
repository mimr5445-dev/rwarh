cmake_minimum_required(VERSION 3.22)
project(rakan_engine LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(rakan_engine SHARED
    core/engine_core.cpp
    core/jni_bridge.cpp
)

target_include_directories(rakan_engine PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}
    ${CMAKE_CURRENT_SOURCE_DIR}/core
)

target_compile_options(rakan_engine PRIVATE -Wall -Wextra -fno-exceptions)

if(ANDROID)
    find_library(LOG_LIB log)
    find_library(ANDROID_LIB android)
    find_library(EGL_LIB EGL)
    find_library(GLES3_LIB GLESv3)
    target_link_libraries(rakan_engine PRIVATE
        ${LOG_LIB}
        ${ANDROID_LIB}
        ${EGL_LIB}
        ${GLES3_LIB}
    )
endif()
