#pragma once
#include <string>

enum quadratic_status {
    QUADRATIC_OK = 0,
    QUADRATIC_INVALID_COEFFICIENT = 1,
    QUADRATIC_NOT_QUADRATIC = 2,
    QUADRATIC_NONFINITE_RESULT = 3
};

enum quadratic_root_kind {
    QUADRATIC_TWO_COMPLEX_ROOTS = 0,
    QUADRATIC_REPEATED_REAL_ROOT = 1,
    QUADRATIC_TWO_DISTINCT_REAL_ROOTS = 2
};

// 统一用实部/虚部表示两根；实根虚部为 0。复根的 im1 为正、im2 为负。
struct quadratic_roots {
    int status = QUADRATIC_INVALID_COEFFICIENT;
    int kind = QUADRATIC_TWO_COMPLEX_ROOTS;
    double re1 = 0.0;
    double im1 = 0.0;
    double re2 = 0.0;
    double im2 = 0.0;
};

struct quadratic_analysis {
    quadratic_roots roots;
    double a = 0.0;
    double b = 0.0;
    double c = 0.0;
    double discriminant = 0.0;
    bool discriminantFinite = false;
    double vertexX = 0.0;
    double vertexY = 0.0;
    bool vertexFinite = false;
    double residual1 = 0.0;
    double residual2 = 0.0;
};

// 纯函数：稳定求根并安全处理极大系数，不读写标准输出。
quadratic_roots quadratic_solve(double a, double b, double c);
quadratic_analysis quadratic_analyze(double a, double b, double c);
const char* quadratic_status_message(int status);
void solve_quadratic_equation();
