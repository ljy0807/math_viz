#pragma once
#include <bits/stdc++.h>

// 输出函数极值求解的子菜单
void findmp_head();
// 用三分法在给定区间内寻找函数的极小值或极大值
void find_extremum(double (*func)(double));
// f(x) = x^2 - 2x + 1
double f(double x);
// g(x) = x^3 - 3x^2 + 3x - 1
double g(double x);
// h(x) = x^4 - 4x^3 + 6x^2 - 4x + 1
double h(double x);
