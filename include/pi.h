#pragma once
#include <bits/stdc++.h>

// 输出计算 π 的子菜单
void pi_head();
// 读入并校验一个区间内的整数
int getValidInput(int min, int max, const std::string& prompt);
// 用莱布尼茨公式计算 π 的近似值
void calculatePiLeibniz();
// 用割圆术计算 π 的近似值
void calculatePiCircumference();
