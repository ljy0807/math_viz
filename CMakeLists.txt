# codemath_lad课程设计 —— CMake 构建脚本（C++17 + MinGW g++）
# 用法：cmake -S . -B build -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Debug
cmake_minimum_required(VERSION 3.16)
project(math_viz LANGUAGES CXX)

# 开启 C++17；编译器需支持该标准（本机为 TDM-GCC 9.2.0，已验证）。
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# 自动扫描 src/ 下的所有 .cpp；以后新增源文件无需修改本文件。
# CONFIGURE_DEPENDS 让构建前自动检查新增或删除的 .cpp。
file(GLOB_RECURSE MATH_VIZ_SOURCES CONFIGURE_DEPENDS
    "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp"
)

add_executable(codemath_lad ${MATH_VIZ_SOURCES})

# 头文件目录：源文件里直接 #include "xxx.h" 即可。
target_include_directories(codemath_lad PRIVATE
    "${CMAKE_CURRENT_SOURCE_DIR}/include"
)

# Windows 下的 MinGW 把源文件中的 UTF-8 中文转换成 GBK 写入程序，
# 这样默认代码页为 GBK 的控制台可以直接显示中文提示。
if(MINGW)
    target_compile_options(codemath_lad PRIVATE -fexec-charset=GBK)
endif()

# 真正的账号数据只保存在本地 data/accounts.txt（含明文密码，不提交 Git）。
# 新克隆的仓库没有该文件，首次配置时从示例文件生成一份，保证可以立即运行。
set(MATH_VIZ_ACCOUNTS_FILE "${CMAKE_CURRENT_SOURCE_DIR}/data/accounts.txt")
if(NOT EXISTS "${MATH_VIZ_ACCOUNTS_FILE}")
    configure_file(
        "${CMAKE_CURRENT_SOURCE_DIR}/data/accounts.example.txt"
        "${MATH_VIZ_ACCOUNTS_FILE}"
        COPYONLY
    )
    message(STATUS "未找到 data/accounts.txt，已从 accounts.example.txt 生成示例数据")
endif()
