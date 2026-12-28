#pragma once
#include <initializer_list>
#include <string>
#include <vector>

constexpr int MAX_MATRIX_DIMENSION = 32;
constexpr int MAX_MATRIX_TRACE_DIM = 6;
constexpr long long MAX_MATRIX_EXPONENT = 1000000000LL;

using Matrix = std::vector<std::vector<long long>>;

enum matrix_status {
    MATRIX_OK = 0,
    MATRIX_INVALID_SHAPE = 1,
    MATRIX_INCOMPATIBLE = 2,
    MATRIX_OVERFLOW = 3,
    MATRIX_INVALID_EXPONENT = 4
};

struct matrix_step {
    std::string phase;     // "cell" | "power-init" | "power-mul" | "power-square" | "row" | "transpose"
    int row = -1;
    int col = -1;
    int bitIndex = -1;
    int bitValue = 0;
    std::string detail;
    std::vector<std::string> terms;
    std::vector<std::string> snapshot; // 行主序十进制字符串
};

struct matrix_trace_result {
    int status = MATRIX_INVALID_SHAPE;
    int rows = 0;
    int cols = 0;
    Matrix result;
    bool isSquare = false;
    std::string trace;
    bool hasDeterminant = false;
    double determinant = 0.0;
    std::vector<matrix_step> steps;
};

// 纯函数数值接口：所有结果元素在完整求和后才检查是否可由 long long 表示。
int matrix_multiply(const Matrix& left, const Matrix& right, Matrix& result);
int matrix_add_checked(const Matrix& left, const Matrix& right, Matrix& result);
int matrix_subtract_checked(const Matrix& left, const Matrix& right, Matrix& result);
int matrix_power_checked(const Matrix& base, long long exponent, Matrix& result);
int matrix_transpose_checked(const Matrix& matrix, Matrix& result);
matrix_trace_result matrix_operate_traced(const std::string& op, const Matrix& left, const Matrix& right, long long exponent);
const char* matrix_status_message(int status);

void matrix_head();
void printMatrix(const Matrix& matrix);
void printMatrix(const std::vector<std::vector<int>>& matrix);
void printMatrix(std::initializer_list<std::initializer_list<long long>> matrix);
bool inputMatrix(Matrix& matrix);
bool inputMatrix(std::vector<std::vector<int>>& matrix);
void mul();
void add();
void sub();
void power();
void transpose();
