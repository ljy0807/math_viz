#pragma once
#include <string>
#include <vector>

constexpr int MAX_BISECTION_ITERATIONS = 200;
constexpr double BISECTION_REL_TOL = 1e-12;

struct bisection_step {
    double left = 0.0;
    double right = 0.0;
    double mid = 0.0;
    double fmid = 0.0;
    double width = 0.0;
};

enum zero_status {
    ZERO_OK = 0,
    ZERO_INVALID_INTERVAL = 1,
    ZERO_OUTSIDE_DOMAIN = 2,
    ZERO_NOT_BRACKETED = 3,
    ZERO_NOT_CONVERGED = 4
};

struct zero_result {
    int status = ZERO_INVALID_INTERVAL;
    double root = 0.0;
    double residual = 0.0;
    int iterations = 0;
    std::vector<bisection_step> steps;
};

double t1(double x); // (x+2)(x-1)(x-3)
double t2(double x); // sin(x)
double t3(double x); // exp(x)-1
double t4(double x); // ln(x)

// 纯函数：二分法并在 steps 中返回真实迭代轨迹，不读写标准输出。
zero_result locate_zero(double (*func)(double), double a, double b);
double (*zero_function_by_id(int functionId))(double);
int zero_function_id_for(double (*func)(double));
const char* zero_status_message(int status);
void find_zerohead();
bool get_valid_input(double& value, const std::string& prompt);
void find_zero(double (*f)(double));
