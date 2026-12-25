#pragma once
#include <bits/stdc++.h>

// 列主元高斯消元法，成功返回 true
bool gaussianElimination(int n, std::vector<std::vector<double>>& A, std::vector<double>& b, std::vector<double>& x);
// 读入线性方程组并求解
void solveLinearSystem();
