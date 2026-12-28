#pragma once
#include <string>

constexpr int MAX_PRECISION = 10000000;
constexpr int MAX_INTEGRAND_ID = 5;

enum integration_status {
    INTEGRAL_OK = 0,
    INTEGRAL_INVALID_ARGUMENT = 1,
    INTEGRAL_OUTSIDE_DOMAIN = 2,
    INTEGRAL_NONFINITE = 3
};

struct integration_result {
    int status = INTEGRAL_INVALID_ARGUMENT;
    double value = 0.0;
    int effectiveN = 0;
};

// 一个中点切片：用于可视化时也由 C++ 计算采样位置、步长和函数值。
struct integration_slice {
    int status = INTEGRAL_INVALID_ARGUMENT;
    double x = 0.0;
    double width = 0.0;
    double value = 0.0;
};

// 原项目的六个被积函数。
double x2(double x);
double sin_x(double x);
double cos_x(double x);
double tan_x(double x);
double ln_x(double x);
double ex(double x);

// 纯函数：检查定义域是否覆盖整个区间（尤其 tan 的极点与 ln 的正半轴要求）。
bool function_defined_on_interval(double (*func)(double), double lo, double hi);
// 纯函数：用中点法/梯形法/Simpson 法积分，先验定义域，使用溢出安全步长与 Kahan 求和。
integration_result integrate_midpoint(double (*func)(double), double a, double b, int n);
integration_result integrate_trapezoid(double (*func)(double), double a, double b, int n);
integration_result integrate_simpson(double (*func)(double), double a, double b, int n);
bool exact_integral_reference(int functionId, double a, double b, double& exactOut);
integration_slice integration_slice_at(double (*func)(double), double a, double b, int n, int index);
// 按稳定编号取被积函数；0..5 分别对应 x²、sin、cos、tan、ln、eˣ。
double (*integrand_by_id(int functionId))(double);
int integrand_id_for(double (*func)(double));
const char* integration_status_message(int status);
void defint_head();
void def_int(double (*f)(double));
