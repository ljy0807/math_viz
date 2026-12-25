#pragma once
#include <bits/stdc++.h>

// 输出二分法求零点的子菜单
void find_zerohead();
// 读入一个 double，读入成功返回 true
bool get_valid_input(double &value, const std::string &prompt);
// 用二分法求函数 f 在给定区间内的零点
void find_zero(double (*f)(double));
// f(x) = (x+2)*(x-1)*(x-3)
double t1(double x);
// f(x) = sin(x)
double t2(double x);
// f(x) = exp(x) - 1
double t3(double x);
// f(x) = ln(x)
double t4(double x);
