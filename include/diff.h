#pragma once
#include <string>
#include <vector>

enum derivative_status {
    DERIVATIVE_OK = 0,
    DERIVATIVE_INVALID_ARGUMENT = 1,
    DERIVATIVE_OUTSIDE_DOMAIN = 2,
    DERIVATIVE_STEP_TOO_SMALL = 3,
    DERIVATIVE_NONFINITE = 4
};

struct derivative_result {
    int status = DERIVATIVE_INVALID_ARGUMENT;
    double value = 0.0;
    double leftPoint = 0.0;
    double rightPoint = 0.0;
    double leftValue = 0.0;
    double rightValue = 0.0;
};

struct derivative_step {
    double h = 0.0;
    double value = 0.0;
    double leftPoint = 0.0;
    double rightPoint = 0.0;
    double leftValue = 0.0;
    double rightValue = 0.0;
    double absError = 0.0;
    bool hasExact = false;
};

struct derivative_sweep_point {
    double h = 0.0;
    double value = 0.0;
    double absError = 0.0;
};

struct derivative_trace_result {
    derivative_result target;
    double centerValue = 0.0;
    bool hasExact = false;
    double exactValue = 0.0;
    std::vector<derivative_step> frames;
    std::vector<derivative_sweep_point> errorSweep;
};

// 纯函数：中心差商，先验证完整邻域定义域与可分辨步长。
derivative_result differentiate(double (*func)(double), double x, double h);
derivative_result differentiate_by_id(int functionId, double x, double h);
bool exact_derivative_by_id(int functionId, double x, double& exactOut);
derivative_trace_result differentiate_trace(int functionId, double x, double targetH);
const char* derivative_status_message(int status);
void diff_head();
void derivative(double (*func)(double));
