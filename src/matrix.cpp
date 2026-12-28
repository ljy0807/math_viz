// matrix.cpp：矩阵运算。整数乘法累加复用高精度整数 big_int 做精确求和，
// 因此只有完整结果的幅值才决定是否超出 long long，不会因可抵消的中间乘积误报溢出。
#include "matrix.h"
#include "high_pre_com.h"
#include "e.h"

#include <cctype>
#include <climits>
#include <cmath>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

using namespace std;

static big_int big_from_long_long(long long value) {
    if (value >= 0) {
        return big_int_from_string(to_string(value));
    }
    unsigned long long magnitude = 0ULL - static_cast<unsigned long long>(value);
    return big_int_neg(big_int_from_string(to_string(magnitude)));
}

static bool long_long_from_big(const big_int& value, long long& output) {
    const big_int positiveLimit = big_int_from_string("9223372036854775807");
    const big_int negativeMagnitudeLimit = big_int_from_string("9223372036854775808");
    big_int magnitude = value;
    magnitude.negative = false;
    if (value.negative) {
        if (big_int_compare(magnitude, negativeMagnitudeLimit) > 0) return false;
    } else {
        if (big_int_compare(magnitude, positiveLimit) > 0) return false;
    }
    unsigned long long accumulator = 0;
    for (size_t i = magnitude.digits.size(); i-- > 0;) {
        accumulator = accumulator * 10ULL + static_cast<unsigned long long>(magnitude.digits[i]);
    }
    if (value.negative) {
        if (accumulator == 9223372036854775808ULL) {
            output = LLONG_MIN;
        } else {
            output = -static_cast<long long>(accumulator);
        }
    } else {
        output = static_cast<long long>(accumulator);
    }
    return true;
}

static bool valid_matrix_shape(const Matrix& matrix) {
    if (matrix.empty() || matrix.size() > static_cast<size_t>(MAX_MATRIX_DIMENSION)) return false;
    size_t columns = matrix.front().size();
    if (columns == 0 || columns > static_cast<size_t>(MAX_MATRIX_DIMENSION)) return false;
    for (const auto& row : matrix) {
        if (row.size() != columns) return false;
    }
    return true;
}

static big_int exact_dot_product(const Matrix& A, const Matrix& B, int row, int column) {
    big_int sum = big_int_from_int(0);
    for (size_t k = 0; k < A[row].size(); ++k) {
        big_int left = big_from_long_long(A[row][k]);
        big_int right = big_from_long_long(B[k][column]);
        sum = big_int_add(sum, big_int_mul(left, right));
    }
    return sum;
}

const char* matrix_status_message(int status) {
    switch (status) {
    case MATRIX_OK: return "矩阵运算成功";
    case MATRIX_INVALID_SHAPE: return "错误: 矩阵必须是非空矩形，行数和列数均不超过 32。";
    case MATRIX_INCOMPATIBLE: return "错误: 两个矩阵的尺寸不满足该运算的要求。";
    case MATRIX_OVERFLOW: return "错误: 矩阵运算结果超出 64 位整数范围！";
    case MATRIX_INVALID_EXPONENT: return "错误: 矩阵幂指数必须为 0 到 1000000000 的整数。";
    default: return "矩阵运算失败";
    }
}

int matrix_multiply(const Matrix& left, const Matrix& right, Matrix& result) {
    if (!valid_matrix_shape(left) || !valid_matrix_shape(right)) return MATRIX_INVALID_SHAPE;
    const int rows = static_cast<int>(left.size());
    const int inner = static_cast<int>(left.front().size());
    if (static_cast<int>(right.size()) != inner) return MATRIX_INCOMPATIBLE;
    const int columns = static_cast<int>(right.front().size());
    Matrix computed(rows, vector<long long>(columns, 0));
    for (int i = 0; i < rows; ++i) {
        for (int j = 0; j < columns; ++j) {
            big_int sum = exact_dot_product(left, right, i, j);
            if (!long_long_from_big(sum, computed[i][j])) return MATRIX_OVERFLOW;
        }
    }
    result = computed;
    return MATRIX_OK;
}

int matrix_add_checked(const Matrix& left, const Matrix& right, Matrix& result) {
    if (!valid_matrix_shape(left) || !valid_matrix_shape(right)) return MATRIX_INVALID_SHAPE;
    if (left.size() != right.size() || left.front().size() != right.front().size()) return MATRIX_INCOMPATIBLE;
    Matrix computed = left;
    for (size_t i = 0; i < left.size(); ++i) {
        for (size_t j = 0; j < left[i].size(); ++j) {
            big_int sum = big_int_add(big_from_long_long(left[i][j]), big_from_long_long(right[i][j]));
            if (!long_long_from_big(sum, computed[i][j])) return MATRIX_OVERFLOW;
        }
    }
    result = computed;
    return MATRIX_OK;
}

int matrix_subtract_checked(const Matrix& left, const Matrix& right, Matrix& result) {
    if (!valid_matrix_shape(left) || !valid_matrix_shape(right)) return MATRIX_INVALID_SHAPE;
    if (left.size() != right.size() || left.front().size() != right.front().size()) return MATRIX_INCOMPATIBLE;
    Matrix computed = left;
    for (size_t i = 0; i < left.size(); ++i) {
        for (size_t j = 0; j < left[i].size(); ++j) {
            big_int difference = big_int_sub(big_from_long_long(left[i][j]), big_from_long_long(right[i][j]));
            if (!long_long_from_big(difference, computed[i][j])) return MATRIX_OVERFLOW;
        }
    }
    result = computed;
    return MATRIX_OK;
}

int matrix_transpose_checked(const Matrix& matrix, Matrix& result) {
    if (!valid_matrix_shape(matrix)) return MATRIX_INVALID_SHAPE;
    const int rows = static_cast<int>(matrix.size());
    const int columns = static_cast<int>(matrix.front().size());
    Matrix computed(columns, vector<long long>(rows, 0));
    for (int i = 0; i < rows; ++i) {
        for (int j = 0; j < columns; ++j) {
            computed[j][i] = matrix[i][j];
        }
    }
    result = computed;
    return MATRIX_OK;
}

int matrix_power_checked(const Matrix& base, long long exponent, Matrix& result) {
    if (!valid_matrix_shape(base) || base.size() != base.front().size()) return MATRIX_INVALID_SHAPE;
    if (exponent < 0 || exponent > MAX_MATRIX_EXPONENT) return MATRIX_INVALID_EXPONENT;
    const int n = static_cast<int>(base.size());
    Matrix accumulator(n, vector<long long>(n, 0));
    for (int i = 0; i < n; ++i) accumulator[i][i] = 1;
    Matrix factor = base;
    long long remaining = exponent;
    while (remaining > 0) {
        if ((remaining & 1LL) != 0) {
            Matrix next;
            int status = matrix_multiply(accumulator, factor, next);
            if (status != MATRIX_OK) return status;
            accumulator = next;
        }
        remaining >>= 1;
        if (remaining > 0) {
            Matrix squared;
            int status = matrix_multiply(factor, factor, squared);
            if (status != MATRIX_OK) return status;
            factor = squared;
        }
    }
    result = accumulator;
    return MATRIX_OK;
}

static vector<string> flatten_matrix_strings(const Matrix& matrix) {
    vector<string> flat;
    if (matrix.empty()) return flat;
    flat.reserve(matrix.size() * matrix.front().size());
    for (const auto& row : matrix) {
        for (long long val : row) {
            flat.push_back(to_string(val));
        }
    }
    return flat;
}

static bool compute_determinant_ld(const Matrix& matrix, double& detOut) {
    size_t n = matrix.size();
    if (n == 0 || n > static_cast<size_t>(MAX_MATRIX_TRACE_DIM) || matrix.front().size() != n) {
        return false;
    }
    vector<vector<long double>> M(n, vector<long double>(n, 0.0L));
    for (size_t i = 0; i < n; ++i) {
        for (size_t j = 0; j < n; ++j) {
            M[i][j] = static_cast<long double>(matrix[i][j]);
        }
    }
    long double det = 1.0L;
    for (size_t k = 0; k < n; ++k) {
        size_t pivot = k;
        long double best = fabsl(M[k][k]);
        for (size_t i = k + 1; i < n; ++i) {
            long double cand = fabsl(M[i][k]);
            if (cand > best) {
                best = cand;
                pivot = i;
            }
        }
        if (best == 0.0L) {
            detOut = 0.0;
            return true;
        }
        if (pivot != k) {
            swap(M[pivot], M[k]);
            det = -det;
        }
        det *= M[k][k];
        for (size_t i = k + 1; i < n; ++i) {
            long double factor = M[i][k] / M[k][k];
            for (size_t j = k + 1; j < n; ++j) {
                M[i][j] -= factor * M[k][j];
            }
        }
    }
    if (!isfinite(det)) return false;
    detOut = static_cast<double>(det);
    return isfinite(detOut);
}

static void populate_square_invariants(matrix_trace_result& info) {
    if (info.status != MATRIX_OK || info.result.empty()) return;
    info.isSquare = info.result.size() == info.result.front().size();
    if (!info.isSquare) return;
    big_int tr = big_int_from_int(0);
    for (size_t i = 0; i < info.result.size(); ++i) {
        tr = big_int_add(tr, big_from_long_long(info.result[i][i]));
    }
    info.trace = big_int_to_string(tr);
    info.hasDeterminant = compute_determinant_ld(info.result, info.determinant);
}

matrix_trace_result matrix_operate_traced(const string& op, const Matrix& left, const Matrix& right, long long exponent) {
    matrix_trace_result info;
    if (op == "multiply") {
        if (!valid_matrix_shape(left) || !valid_matrix_shape(right)) { info.status = MATRIX_INVALID_SHAPE; return info; }
        size_t rows = left.size();
        size_t inner = left.front().size();
        if (right.size() != inner) { info.status = MATRIX_INCOMPATIBLE; return info; }
        size_t cols = right.front().size();
        Matrix computed(rows, vector<long long>(cols, 0));
        bool record = rows <= static_cast<size_t>(MAX_MATRIX_TRACE_DIM) && cols <= static_cast<size_t>(MAX_MATRIX_TRACE_DIM);
        for (size_t i = 0; i < rows; ++i) {
            for (size_t j = 0; j < cols; ++j) {
                big_int sum = big_int_from_int(0);
                vector<string> terms;
                for (size_t k = 0; k < inner; ++k) {
                    big_int prod = big_int_mul(big_from_long_long(left[i][k]), big_from_long_long(right[k][j]));
                    sum = big_int_add(sum, prod);
                    if (record) {
                        terms.push_back(to_string(left[i][k]) + "*" + to_string(right[k][j]) + "=" + big_int_to_string(prod));
                    }
                }
                if (!long_long_from_big(sum, computed[i][j])) {
                    info.status = MATRIX_OVERFLOW;
                    return info;
                }
                if (record) {
                    matrix_step step;
                    step.phase = "cell";
                    step.row = static_cast<int>(i);
                    step.col = static_cast<int>(j);
                    step.detail = big_int_to_string(sum);
                    step.terms = std::move(terms);
                    step.snapshot = flatten_matrix_strings(computed);
                    info.steps.push_back(std::move(step));
                }
            }
        }
        info.status = MATRIX_OK;
        info.rows = static_cast<int>(rows);
        info.cols = static_cast<int>(cols);
        info.result = std::move(computed);
        populate_square_invariants(info);
        return info;
    }
    if (op == "add" || op == "subtract") {
        bool isAdd = op == "add";
        info.status = isAdd ? matrix_add_checked(left, right, info.result) : matrix_subtract_checked(left, right, info.result);
        if (info.status != MATRIX_OK) return info;
        info.rows = static_cast<int>(info.result.size());
        info.cols = static_cast<int>(info.result.front().size());
        if (info.rows <= MAX_MATRIX_TRACE_DIM && info.cols <= MAX_MATRIX_TRACE_DIM) {
            Matrix running = left;
            for (int i = 0; i < info.rows; ++i) {
                size_t ri = static_cast<size_t>(i);
                vector<string> terms;
                for (int j = 0; j < info.cols; ++j) {
                    size_t cj = static_cast<size_t>(j);
                    running[ri][cj] = info.result[ri][cj];
                    terms.push_back(to_string(left[ri][cj]) + (isAdd ? "+" : "-") + to_string(right[ri][cj]) + "=" + to_string(info.result[ri][cj]));
                }
                matrix_step step;
                step.phase = "row";
                step.row = i;
                step.terms = std::move(terms);
                step.snapshot = flatten_matrix_strings(running);
                info.steps.push_back(std::move(step));
            }
        }
        populate_square_invariants(info);
        return info;
    }
    if (op == "transpose") {
        info.status = matrix_transpose_checked(left, info.result);
        if (info.status != MATRIX_OK) return info;
        info.rows = static_cast<int>(info.result.size());
        info.cols = static_cast<int>(info.result.front().size());
        if (info.rows <= MAX_MATRIX_TRACE_DIM && info.cols <= MAX_MATRIX_TRACE_DIM) {
            matrix_step before;
            before.phase = "transpose";
            before.detail = "orig";
            before.snapshot = flatten_matrix_strings(left);
            info.steps.push_back(std::move(before));
            matrix_step after;
            after.phase = "transpose";
            after.detail = "done";
            after.snapshot = flatten_matrix_strings(info.result);
            info.steps.push_back(std::move(after));
        }
        populate_square_invariants(info);
        return info;
    }
    if (op == "power") {
        if (!valid_matrix_shape(left) || left.size() != left.front().size()) { info.status = MATRIX_INVALID_SHAPE; return info; }
        if (exponent < 0 || exponent > MAX_MATRIX_EXPONENT) { info.status = MATRIX_INVALID_EXPONENT; return info; }
        size_t n = left.size();
        bool record = n <= static_cast<size_t>(MAX_MATRIX_TRACE_DIM);
        Matrix accumulator(n, vector<long long>(n, 0));
        for (size_t i = 0; i < n; ++i) accumulator[i][i] = 1;
        if (record) {
            matrix_step init;
            init.phase = "power-init";
            init.detail = "I";
            init.snapshot = flatten_matrix_strings(accumulator);
            info.steps.push_back(std::move(init));
        }
        Matrix factor = left;
        long long remaining = exponent;
        int bitIdx = 0;
        while (remaining > 0) {
            int bitVal = static_cast<int>(remaining & 1LL);
            if (bitVal != 0) {
                Matrix next;
                int st = matrix_multiply(accumulator, factor, next);
                if (st != MATRIX_OK) { info.status = st; return info; }
                accumulator = std::move(next);
                if (record) {
                    matrix_step step;
                    step.phase = "power-mul";
                    step.bitIndex = bitIdx;
                    step.bitValue = 1;
                    step.detail = "acc *= A^(2^" + to_string(bitIdx) + ")";
                    step.snapshot = flatten_matrix_strings(accumulator);
                    info.steps.push_back(std::move(step));
                }
            }
            remaining >>= 1;
            if (remaining > 0) {
                Matrix squared;
                int st = matrix_multiply(factor, factor, squared);
                if (st != MATRIX_OK) { info.status = st; return info; }
                factor = std::move(squared);
                if (record) {
                    matrix_step step;
                    step.phase = "power-square";
                    step.bitIndex = bitIdx + 1;
                    step.bitValue = static_cast<int>(remaining & 1LL);
                    step.detail = "base = A^(2^" + to_string(bitIdx + 1) + ")";
                    step.snapshot = flatten_matrix_strings(factor);
                    info.steps.push_back(std::move(step));
                }
            }
            ++bitIdx;
        }
        info.status = MATRIX_OK;
        info.rows = static_cast<int>(n);
        info.cols = static_cast<int>(n);
        info.result = std::move(accumulator);
        populate_square_invariants(info);
        return info;
    }
    info.status = MATRIX_INVALID_SHAPE;
    return info;
}

void matrix_head() {
    cout << "矩阵运算" << endl;
    cout << "1. 矩阵乘法" << endl;
    cout << "2. 矩阵加法" << endl;
    cout << "3. 矩阵减法" << endl;
    cout << "4. 矩阵幂运算" << endl;
    cout << "5. 矩阵转置" << endl;
    cout << "0. 退出" << endl;
    cout << "请输入您的选择：";
}

void printMatrix(const Matrix& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return;
    }
    for (const auto& row : matrix) {
        for (long long value : row) cout << value << " ";
        cout << endl;
    }
    cout << endl;
}

void printMatrix(const vector<vector<int>>& matrix) {
    Matrix converted(matrix.size());
    for (size_t i = 0; i < matrix.size(); ++i) converted[i].assign(matrix[i].begin(), matrix[i].end());
    printMatrix(converted);
}

void printMatrix(initializer_list<initializer_list<long long>> matrix) {
    Matrix converted;
    for (const auto& row : matrix) converted.emplace_back(row.begin(), row.end());
    printMatrix(converted);
}

bool inputMatrix(Matrix& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return false;
    }
    cout << "请输入矩阵元素：" << endl;
    for (auto& row : matrix) {
        for (auto& value : row) {
            if (!(cin >> value)) {
                cout << "输入的不是整数!" << endl;
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                return false;
            }
        }
    }
    // 接受行尾的水平空白；只有后续确有非空白内容时才报告多余输入。
    int next = cin.peek();
    while (next == ' ' || next == '\t' || next == '\r') {
        cin.get();
        next = cin.peek();
    }
    if (next == '\n') {
        cin.get();
        return true;
    }
    if (next == EOF) {
        return true;
    }
    cout << "输入多余的元素!" << endl;
    cin.clear();
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    return false;
}

bool inputMatrix(vector<vector<int>>& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return false;
    }
    Matrix temp(matrix.size());
    for (size_t i = 0; i < matrix.size(); ++i) temp[i].resize(matrix[i].size());
    if (!inputMatrix(temp)) return false;
    for (size_t i = 0; i < matrix.size(); ++i) {
        for (size_t j = 0; j < matrix[i].size(); ++j) {
            if (temp[i][j] < numeric_limits<int>::min() || temp[i][j] > numeric_limits<int>::max()) {
                cout << "输入的数字超出 int 范围!" << endl;
                return false;
            }
            matrix[i][j] = static_cast<int>(temp[i][j]);
        }
    }
    return true;
}

static bool read_positive_dimension(int& value) {
    string token;
    if (!(cin >> token)) return false;
    return parse_positive_integer(token, value) && value <= MAX_MATRIX_DIMENSION;
}

static bool parse_nonnegative_integer(const string& text, long long& value) {
    if (text.empty() || text.size() > 10) return false;
    long long parsed = 0;
    for (size_t i = 0; i < text.size(); ++i) {
        if (text[i] < '0' || text[i] > '9') return false;
        parsed = parsed * 10 + (text[i] - '0');
        if (parsed > MAX_MATRIX_EXPONENT) return false;
    }
    value = parsed;
    return true;
}

void mul() {
    cout << "矩阵乘法" << endl;
    int rows1 = 0, cols1 = 0, rows2 = 0, cols2 = 0;
    cout << "请输入矩阵1的行数和列数:" << endl;
    if (!(cin >> rows1 >> cols1) || rows1 <= 0 || cols1 <= 0 || rows1 > MAX_MATRIX_DIMENSION || cols1 > MAX_MATRIX_DIMENSION) {
        cout << matrix_status_message(MATRIX_INVALID_SHAPE) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return;
    }
    cout << "请输入矩阵2的行数和列数:" << endl;
    if (!read_positive_dimension(rows2) || !read_positive_dimension(cols2)) {
        cout << matrix_status_message(MATRIX_INVALID_SHAPE) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return;
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    if (cols1 != rows2) {
        cout << "不能相乘,矩阵1的列数必须等于矩阵2的行数!" << endl;
        return;
    }
    Matrix matrix1(rows1, vector<long long>(cols1));
    if (!inputMatrix(matrix1)) return;
    Matrix matrix2(rows2, vector<long long>(cols2));
    if (!inputMatrix(matrix2)) return;
    Matrix result;
    int status = matrix_multiply(matrix1, matrix2, result);
    if (status != MATRIX_OK) {
        cout << matrix_status_message(status) << endl;
        return;
    }
    cout << "矩阵1和矩阵2相乘的结果为:" << endl;
    printMatrix(result);
}

static bool read_two_shapes(int& rows1, int& cols1, int& rows2, int& cols2) {
    cout << "请输入矩阵1的行数和列数:" << endl;
    if (!(cin >> rows1 >> cols1) || rows1 <= 0 || cols1 <= 0 || rows1 > MAX_MATRIX_DIMENSION || cols1 > MAX_MATRIX_DIMENSION) {
        cout << matrix_status_message(MATRIX_INVALID_SHAPE) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return false;
    }
    cout << "请输入矩阵2的行数和列数:" << endl;
    if (!read_positive_dimension(rows2) || !read_positive_dimension(cols2)) {
        cout << matrix_status_message(MATRIX_INVALID_SHAPE) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return false;
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    return true;
}

void add() {
    cout << "矩阵加法" << endl;
    int rows1 = 0, cols1 = 0, rows2 = 0, cols2 = 0;
    if (!read_two_shapes(rows1, cols1, rows2, cols2)) return;
    if (rows1 != rows2 || cols1 != cols2) {
        cout << "不能相加,矩阵1和矩阵2的行数和列数必须相同!" << endl;
        return;
    }
    Matrix matrix1(rows1, vector<long long>(cols1));
    if (!inputMatrix(matrix1)) return;
    Matrix matrix2(rows2, vector<long long>(cols2));
    if (!inputMatrix(matrix2)) return;
    Matrix result;
    int status = matrix_add_checked(matrix1, matrix2, result);
    if (status != MATRIX_OK) {
        cout << matrix_status_message(status) << endl;
        return;
    }
    cout << "矩阵1和矩阵2相加的结果为:" << endl;
    printMatrix(result);
}

void sub() {
    cout << "矩阵减法" << endl;
    int rows1 = 0, cols1 = 0, rows2 = 0, cols2 = 0;
    if (!read_two_shapes(rows1, cols1, rows2, cols2)) return;
    if (rows1 != rows2 || cols1 != cols2) {
        cout << "不能相减,矩阵1和矩阵2的行数和列数必须相同!" << endl;
        return;
    }
    Matrix matrix1(rows1, vector<long long>(cols1));
    if (!inputMatrix(matrix1)) return;
    Matrix matrix2(rows2, vector<long long>(cols2));
    if (!inputMatrix(matrix2)) return;
    Matrix result;
    int status = matrix_subtract_checked(matrix1, matrix2, result);
    if (status != MATRIX_OK) {
        cout << matrix_status_message(status) << endl;
        return;
    }
    cout << "矩阵1和矩阵2相减的结果为:" << endl;
    printMatrix(result);
}

void power() {
    cout << "矩阵幂运算" << endl;
    int rows = 0, cols = 0;
    cout << "请输入矩阵的行数和列数:" << endl;
    if (!(cin >> rows >> cols) || rows <= 0 || cols <= 0 || rows > MAX_MATRIX_DIMENSION || cols > MAX_MATRIX_DIMENSION) {
        cout << matrix_status_message(MATRIX_INVALID_SHAPE) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return;
    }
    if (rows != cols) {
        cout << "只能对方阵进行幂运算!" << endl;
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return;
    }
    cout << "请输入矩阵的指数:" << endl;
    string exponentToken;
    long long exponent = 0;
    if (!(cin >> exponentToken) || !parse_nonnegative_integer(exponentToken, exponent)) {
        cout << matrix_status_message(MATRIX_INVALID_EXPONENT) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return;
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    Matrix matrix(rows, vector<long long>(cols));
    if (!inputMatrix(matrix)) return;
    Matrix result;
    int status = matrix_power_checked(matrix, exponent, result);
    if (status != MATRIX_OK) {
        cout << matrix_status_message(status) << endl;
        return;
    }
    cout << "矩阵的" << exponent << "次方为:" << endl;
    printMatrix(result);
}

void transpose() {
    cout << "矩阵转置" << endl;
    int rows = 0, cols = 0;
    cout << "请输入矩阵的行数和列数:" << endl;
    if (!(cin >> rows >> cols) || rows <= 0 || cols <= 0 || rows > MAX_MATRIX_DIMENSION || cols > MAX_MATRIX_DIMENSION) {
        cout << matrix_status_message(MATRIX_INVALID_SHAPE) << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return;
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    Matrix matrix(rows, vector<long long>(cols));
    if (!inputMatrix(matrix)) return;
    Matrix result;
    int status = matrix_transpose_checked(matrix, result);
    if (status != MATRIX_OK) {
        cout << matrix_status_message(status) << endl;
        return;
    }
    cout << "矩阵的转置为:" << endl;
    printMatrix(result);
}
