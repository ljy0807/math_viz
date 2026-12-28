#pragma once
#include <string>
#include <vector>

constexpr int MAX_E_ORDER = 20;

// e 的阶乘级数一帧：term 是本次新增的 1/n!，value 是前 n 项部分和。
struct e_series_frame {
    int n = 0;
    double term = 0.0;
    double value = 0.0;
    double absError = 0.0;
};

// 纯函数：计算 1..n 的阶乘级数，n 必须在 1..20；非法返回 false。
bool e_series_at(int n, e_series_frame& frame);
std::vector<e_series_frame> e_series_batch(int maxN);
// 从完整输入行解析正整数，拒绝 1e2、小数、尾随字符。
bool parse_positive_integer(const std::string& text, int& value);
// 命令行入口：按阶乘级数计算 e。
void calculate_e();
