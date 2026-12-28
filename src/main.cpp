// main.cpp：程序入口
#include "menu.h"
#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#endif
int main()
{
#ifdef _WIN32
    // 原生 CLI 与账号文件、Web 实验台统一使用 UTF-8。
    SetConsoleCP(CP_UTF8);
    SetConsoleOutputCP(CP_UTF8);
#endif
    displayMenu();
    return 0;
}
