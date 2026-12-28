#pragma once
#include <string>
#include <vector>

constexpr int MAX_LINEAR_ORDER = 32;
constexpr int MAX_LINEAR_TRACE_ORDER = 6;

enum linear_status {
    LINEAR_OK = 0,
    LINEAR_INVALID_ARGUMENT = 1,
    LINEAR_SINGULAR = 2,
    LINEAR_NONFINITE = 3
};

struct linear_elim_step {
    std::string phase;     // "init" | "swap" | "eliminate" | "backsub" | "done"
    int pivotCol = -1;
    int pivotRow = -1;
    int targetRow = -1;
    double factor = 0.0;
    std::vector<double> augMatrix; // 行主序 n * (n + 1)，仅 n <= 6 时填充
    std::vector<double> partialX;
};

struct plane_3d {
    double a = 0.0;
    double b = 0.0;
    double c = 0.0;
    double d = 0.0; // a*x + b*y + c*z = d
    double nx = 0.0;
    double ny = 0.0;
    double nz = 0.0;
};

struct line_3d {
    bool valid = false;
    int planeI = 0;
    int planeJ = 1;
    double px = 0.0;
    double py = 0.0;
    double pz = 0.0;
    double dx = 0.0;
    double dy = 0.0;
    double dz = 0.0;
};

struct linear_trace_result {
    int status = LINEAR_INVALID_ARGUMENT;
    int n = 0;
    std::vector<double> x;
    double maxResidual = 0.0;
    double relativeResidual = 0.0;
    double determinant = 0.0;
    bool hasDeterminant = false;
    std::vector<linear_elim_step> steps;
    std::vector<plane_3d> planes;
    std::vector<line_3d> lines;
};

// 纯函数：列尺度平衡 + 行尺度列主元高斯消元，不读写标准输出。
int solve_linear_system(int n, std::vector<std::vector<double>> A, std::vector<double> b, std::vector<double>& x);
linear_trace_result solve_linear_system_traced(int n, const std::vector<std::vector<double>>& A, const std::vector<double>& b);
// 兼容原接口：成功返回 true；奇异时向 cout 输出原提示。
bool gaussianElimination(int n, std::vector<std::vector<double>>& A, std::vector<double>& b, std::vector<double>& x);
const char* linear_status_message(int status);
void solveLinearSystem();
