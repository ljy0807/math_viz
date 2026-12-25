#pragma once
#include <bits/stdc++.h>

constexpr int MAX_PRECISION = 10000000; // 设置一个合理的上限值

// 输出定积分运算的子菜单
void defint_head();
// 用中点法计算函数 f 在 [a, b] 上的定积分
void def_int(double (*f)(double));
// f(x) = x^2
double x2(double x);
// f(x) = sin(x)
double sin_x(double x);
// f(x) = cos(x)
double cos_x(double x);
// f(x) = tan(x)
double tan_x(double x);
// f(x) = ln(x)
double ln_x(double x);
// f(x) = e^x
double ex(double x);
