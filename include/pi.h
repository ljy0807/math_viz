#pragma once
#include <string>
#include <vector>

struct pi_frame {
    int n = 0;
    double value = 0.0;
    double absError = 0.0;
};

// 两种算法均属于原项目的 π 计算模块；非法参数返回 NaN。
double exact_pi_value();
double leibniz_pi_value(int terms);
double inscribed_pi_value(int sides);
std::vector<pi_frame> pi_inscribed_batch(int maxSides);
std::vector<pi_frame> pi_leibniz_batch(int maxTerms);
// 在给定闭区间内严格读取整数；EOF 返回 false。
bool read_bounded_integer(int minValue, int maxValue, const std::string& prompt, int& value);
void pi_head();
int getValidInput(int min, int max, const std::string& prompt);
void calculatePiLeibniz();
void calculatePiCircumference();
