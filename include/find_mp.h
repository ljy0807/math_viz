#pragma once
#include <string>
#include <vector>

constexpr int EXTREMUM_GRID_SAMPLES = 2000;
constexpr int EXTREMUM_GOLDEN_MAX_ITER = 4096;
constexpr int EXTREMUM_MAX_TRACE_STEPS = 40;

// 原项目的三个示例函数，使用因式形式以减小重根附近的相消误差。
double f(double x); // (x-1)^2
double g(double x); // (x-1)^3
double h(double x); // (x-1)^4

enum extremum_status {
    EXTREMUM_OK = 0,
    EXTREMUM_INVALID_ARGUMENT = 1,
    EXTREMUM_OUTSIDE_DOMAIN = 2,
    EXTREMUM_RANGE_TOO_WIDE = 3,
    EXTREMUM_OVERFLOW = 4
};

struct extremum_result {
    int status = EXTREMUM_INVALID_ARGUMENT;
    double x = 0.0;
    double value = 0.0;
    int evaluations = 0;
};

struct extremum_step {
    double left = 0.0;
    double right = 0.0;
    double x1 = 0.0;
    double x2 = 0.0;
    double f1 = 0.0;
    double f2 = 0.0;
    double bestX = 0.0;
    double bestF = 0.0;
};

struct extremum_trace_result {
    extremum_result optimal;
    std::vector<extremum_step> steps;
};

// 纯函数：在闭区间上对连续函数做网格定位与黄金分割细化。
// 这是有边界的数值启发式，不承诺发现比最粗网格更窄的任意孤立峰；界面只对支持的示例函数开放。
extremum_result optimize_extremum(double (*func)(double), int seekMinimum, double a, double b);
extremum_trace_result trace_extremum(double (*func)(double), int seekMinimum, double a, double b);
double (*extremum_function_by_id(int functionId))(double);
int extremum_function_id_for(double (*func)(double));
const char* extremum_status_message(int status);
void findmp_head();
void find_extremum(double (*func)(double));
