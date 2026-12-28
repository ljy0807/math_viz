#pragma once
#include <bits/stdc++.h>

// 输出矩阵运算的子菜单
void matrix_head();
// 打印矩阵
void printMatrix(const std::vector<std::vector<long long>>& matrix);
// 兼容旧接口：保留 vector<vector<int>> 版本，便于已有调用方编译
void printMatrix(const std::vector<std::vector<int>>& matrix);
// 读入矩阵元素，读入失败返回 false
bool inputMatrix(std::vector<std::vector<long long>>& matrix);
// 兼容旧接口：保留 vector<vector<int>> 版本
bool inputMatrix(std::vector<std::vector<int>>& matrix);
// 矩阵乘法
void mul();
// 矩阵加法
void add();
// 矩阵减法
void sub();
// 矩阵幂运算
void power();
// 矩阵转置
void transpose();
