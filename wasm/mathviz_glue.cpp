// mathviz_glue.cpp — 极薄的 Emscripten 导出胶水层（不属于原 C++ 业务项目）
// 所有数学求解都直接调用 codemath_lab 的原函数；本文件只负责：
//   1. 把前端参数写成原交互函数期望的 std::cin 文本；
//   2. 临时捕获原函数的 std::cout / std::cerr 原始输出；
//   3. 把原函数已经算好的数值返回给 JavaScript，绝不重新实现任何算法。
#include <emscripten/emscripten.h>

#include <cmath>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

#include "change_base.h"
#include "def_int.h"
#include "diff.h"
#include "e.h"
#include "find_mp.h"
#include "find_zerop.h"
#include "high_pre_com.h"
#include "main_menu.h"
#include "matrix.h"
#include "pi.h"
#include "sol_lin_equ.h"
#include "sol_qua_equ.h"

using namespace std;

static string g_last_output;
static string g_last_trace;

// 运行一个原项目函数，输入来自 input，完整输出保留在 g_last_output。
template <typename Callable>
static void captureOutput(const string& input, Callable callable)
{
    g_last_trace.clear();
    istringstream source(input);
    ostringstream sink;
    ostringstream errorSink;

    streambuf* oldCin = cin.rdbuf();
    streambuf* oldCout = cout.rdbuf();
    streambuf* oldCerr = cerr.rdbuf();
    ios::iostate oldCinState = cin.rdstate();
    ios::iostate oldCoutState = cout.rdstate();
    ios::iostate oldCerrState = cerr.rdstate();
    ios::fmtflags oldCinFlags = cin.flags();
    ios::fmtflags oldCoutFlags = cout.flags();
    ios::fmtflags oldCerrFlags = cerr.flags();
    streamsize oldCinPrecision = cin.precision();
    streamsize oldCoutPrecision = cout.precision();
    streamsize oldCerrPrecision = cerr.precision();
    char oldCinFill = cin.fill();
    char oldCoutFill = cout.fill();
    char oldCerrFill = cerr.fill();

    cin.clear();
    cin.rdbuf(source.rdbuf());
    cout.clear();
    cout.rdbuf(sink.rdbuf());
    cerr.clear();
    cerr.rdbuf(errorSink.rdbuf());
    // 原函数计算的是完整 double；提高输出有效位，避免捕获时被默认 6 位截断。
    cout << setprecision(17);
    cerr << setprecision(17);

    try {
        callable();
    } catch (const exception& error) {
        errorSink << "C++ exception: " << error.what() << '\n';
    } catch (...) {
        errorSink << "C++ exception: unknown\n";
    }

    const string normal = sink.str();
    const string errors = errorSink.str();
    cin.clear(oldCinState);
    cin.rdbuf(oldCin);
    cin.flags(oldCinFlags);
    cin.precision(oldCinPrecision);
    cin.fill(oldCinFill);
    cout.clear(oldCoutState);
    cout.rdbuf(oldCout);
    cout.flags(oldCoutFlags);
    cout.precision(oldCoutPrecision);
    cout.fill(oldCoutFill);
    cerr.clear(oldCerrState);
    cerr.rdbuf(oldCerr);
    cerr.flags(oldCerrFlags);
    cerr.precision(oldCerrPrecision);
    cerr.fill(oldCerrFill);

    g_last_output = normal;
    if (!errors.empty()) {
        if (!g_last_output.empty() && g_last_output.back() != '\n') {
            g_last_output.push_back('\n');
        }
        g_last_output += errors;
    }
}

// 从原函数输出末尾取出一个数字；找不到时返回 NaN。
static double lastNumber(const string& output)
{
    size_t end = output.size();
    while (end > 0) {
        while (end > 0 && isspace(static_cast<unsigned char>(output[end - 1]))) {
            --end;
        }
        size_t start = end;
        while (start > 0) {
            const char c = output[start - 1];
            if (isalnum(static_cast<unsigned char>(c)) || c == '.' || c == '+' || c == '-') {
                --start;
            } else {
                break;
            }
        }
        if (start < end) {
            const string token = output.substr(start, end - start);
            char* parsedEnd = nullptr;
            const double value = strtod(token.c_str(), &parsedEnd);
            if (parsedEnd != token.c_str() && *parsedEnd == '\0') {
                return value;
            }
        }
        if (start == 0) {
            break;
        }
        end = start - 1;
    }
    return numeric_limits<double>::quiet_NaN();
}

static double parseAfter(const string& output, const string& marker)
{
    const size_t position = output.rfind(marker);
    if (position == string::npos) {
        return numeric_limits<double>::quiet_NaN();
    }
    const char* begin = output.c_str() + position + marker.size();
    char* end = nullptr;
    const double value = strtod(begin, &end);
    return end == begin ? numeric_limits<double>::quiet_NaN() : value;
}

// 原项目里实际存在的函数指针；仅按编号选择，不另写函数体。
static double (*integrand(int id))(double)
{
    switch (id) {
    case 0: return x2;
    case 1: return sin_x;
    case 2: return cos_x;
    case 3: return tan_x;
    case 4: return ln_x;
    case 5: return ex;
    default: return nullptr;
    }
}

static string matrixLines(const int* matrix)
{
    ostringstream text;
    for (int row = 0; row < 2; ++row) {
        text << matrix[row * 2] << ' ' << matrix[row * 2 + 1] << '\n';
    }
    return text.str();
}

extern "C" {

EMSCRIPTEN_KEEPALIVE const char* mv_core_info()
{
    return "codemath_lab procedural C++17 core + original C++ account menu, compiled directly to WebAssembly by Emscripten";
}

// 原函数：main_menu()（src/main_menu.cpp）的登录分支。
// 输入流依次给出菜单选项 1、用户名、密码；失败时再从原菜单选 3 返回，
// 避免交互式原函数在 EOF 上等待。返回值完全由原 main_menu() 的 bool 决定。
EMSCRIPTEN_KEEPALIVE int mv_login(const char* username, const char* password)
{
    const string user = username == nullptr ? "" : username;
    const string key = password == nullptr ? "" : password;
    ostringstream input;
    input << "1\n" << user << '\n' << key << "\n3\n";
    int authenticated = 0;
    captureOutput(input.str(), [&authenticated]() { authenticated = main_menu() ? 1 : 0; });
    return authenticated;
}

// 原函数：main_menu()（src/main_menu.cpp）的注册分支。
// 是否注册成功只从原函数自己的输出判定；账号校验、密码规则和文件追加
// 全部由原 main_menu()/check_key()/write_account_to_file() 执行。
EMSCRIPTEN_KEEPALIVE int mv_register(const char* classKey, const char* username, const char* password)
{
    const string klass = classKey == nullptr ? "" : classKey;
    const string user = username == nullptr ? "" : username;
    const string key = password == nullptr ? "" : password;
    ostringstream input;
    input << "2\n" << klass << '\n' << user << '\n' << key << "\n3\n";
    captureOutput(input.str(), []() { main_menu(); });
    return g_last_output.find("注册成功!") != string::npos ? 1 : 0;
}

// 原函数：calculatePiLeibniz()（src/pi.cpp）
EMSCRIPTEN_KEEPALIVE double mv_pi_leibniz(int terms)
{
    ostringstream input;
    input << terms << '\n';
    captureOutput(input.str(), []() { calculatePiLeibniz(); });
    if (g_last_output.find("近似值为:") == string::npos) {
        return numeric_limits<double>::quiet_NaN();
    }
    return lastNumber(g_last_output);
}

// 原函数：calculatePiCircumference()（src/pi.cpp）
EMSCRIPTEN_KEEPALIVE double mv_pi_circle(int sides)
{
    ostringstream input;
    input << sides << '\n';
    captureOutput(input.str(), []() { calculatePiCircumference(); });
    if (g_last_output.find("近似值为:") == string::npos) {
        return numeric_limits<double>::quiet_NaN();
    }
    return lastNumber(g_last_output);
}

// 原函数：calculate_e()（src/e.cpp）
EMSCRIPTEN_KEEPALIVE double mv_e(int terms)
{
    ostringstream input;
    input << terms << '\n';
    captureOutput(input.str(), []() { calculate_e(); });
    return lastNumber(g_last_output);
}

// 原函数：def_int()（src/def_int.cpp）
EMSCRIPTEN_KEEPALIVE double mv_integral(int functionId, double a, double b, int n)
{
    double (*function)(double) = integrand(functionId);
    if (function == nullptr) {
        g_last_output = "未知被积函数编号";
        return numeric_limits<double>::quiet_NaN();
    }
    ostringstream input;
    input << setprecision(17) << a << ' ' << b << ' ' << n << '\n';
    captureOutput(input.str(), [function]() { def_int(function); });
    if (g_last_output.find("结果:") == string::npos) {
        return numeric_limits<double>::quiet_NaN();
    }
    return lastNumber(g_last_output);
}

// 原函数：derivative()（src/diff.cpp）
EMSCRIPTEN_KEEPALIVE double mv_derivative(int functionId, double x, double h)
{
    double (*function)(double) = integrand(functionId);
    if (function == nullptr) {
        g_last_output = "未知求导函数编号";
        return numeric_limits<double>::quiet_NaN();
    }
    ostringstream input;
    input << setprecision(17) << x << ' ' << h << '\n';
    captureOutput(input.str(), [function]() { derivative(function); });
    if (g_last_output.find("求导结果为:") == string::npos) {
        return numeric_limits<double>::quiet_NaN();
    }
    return lastNumber(g_last_output);
}

// 原函数：find_zero()（src/find_zerop.cpp）
EMSCRIPTEN_KEEPALIVE double mv_root(int functionId, double a, double b)
{
    double (*function)(double) = nullptr;
    switch (functionId) {
    case 0: function = t1; break;
    case 1: function = t2; break;
    case 2: function = t3; break;
    case 3: function = t4; break;
    default: break;
    }
    if (function == nullptr) {
        g_last_output = "未知零点函数编号";
        return numeric_limits<double>::quiet_NaN();
    }
    ostringstream input;
    // get_valid_input 每次读取一个端点后会丢弃该行剩余字符，所以端点各占一行。
    input << setprecision(17) << a << '\n' << b << '\n';
    captureOutput(input.str(), [function]() { find_zero(function); });
    return parseAfter(g_last_output, "x = ");
}

// 原函数：find_extremum()（src/find_mp.cpp）
EMSCRIPTEN_KEEPALIVE double mv_extremum(int functionId, int findMinimum, double a, double b)
{
    double (*function)(double) = nullptr;
    switch (functionId) {
    case 0: function = f; break;
    case 1: function = g; break;
    case 2: function = h; break;
    default: break;
    }
    if (function == nullptr) {
        g_last_output = "未知极值函数编号";
        return numeric_limits<double>::quiet_NaN();
    }
    // find_extremum 的原始交互代码会多读一次类型与区间；如实用重复的同一组参数驱动。
    ostringstream input;
    input << setprecision(17) << findMinimum << '\n' << findMinimum << '\n'
          << a << ' ' << b << '\n' << a << ' ' << b << '\n';
    captureOutput(input.str(), [function]() { find_extremum(function); });
    return parseAfter(g_last_output, "极值点为：");
}

// 原函数：x2/sin_x/cos_x/tan_x/ln_x/ex/f/g/h/t1/t2/t3/t4
// 供画布先向 C++ 取函数值再绘制曲线；不承担求解。
EMSCRIPTEN_KEEPALIVE double mv_eval(int functionId, double x)
{
    switch (functionId) {
    case 0: return x2(x);
    case 1: return sin_x(x);
    case 2: return cos_x(x);
    case 3: return tan_x(x);
    case 4: return ln_x(x);
    case 5: return ex(x);
    case 6: return f(x);
    case 7: return g(x);
    case 8: return h(x);
    case 9: return t1(x);
    case 10: return t2(x);
    case 11: return t3(x);
    case 12: return t4(x);
    default: return numeric_limits<double>::quiet_NaN();
    }
}

// 原函数：solve_quadratic_equation()（src/sol_qua_equ.cpp），输出原始求解文本。
EMSCRIPTEN_KEEPALIVE const char* mv_quadratic(double a, double b, double c)
{
    ostringstream input;
    input << setprecision(17) << a << ' ' << b << ' ' << c << '\n';
    captureOutput(input.str(), []() { solve_quadratic_equation(); });
    return g_last_output.c_str();
}

// 原函数：mul/add/sub/power/transpose（src/matrix.cpp），矩阵固定 2×2。
EMSCRIPTEN_KEEPALIVE const char* mv_matrix(int operation, const int* first, const int* second, int exponent)
{
    ostringstream input;
    if (operation == 0) {
        input << "2 2\n2 2\n" << matrixLines(first) << matrixLines(second);
        captureOutput(input.str(), []() { mul(); });
    } else if (operation == 1) {
        // add() 先读入两个矩阵的行列数，再依次读入两个矩阵元素。
        input << "2 2\n2 2\n" << matrixLines(first) << matrixLines(second);
        captureOutput(input.str(), []() { add(); });
    } else if (operation == 2) {
        // sub() 先读矩阵 1 及其元素，再读矩阵 2 的行列数和元素。
        input << "2 2\n" << matrixLines(first) << "2 2\n" << matrixLines(second);
        captureOutput(input.str(), []() { sub(); });
    } else if (operation == 3) {
        input << "2 2\n" << exponent << '\n' << matrixLines(first);
        captureOutput(input.str(), []() { power(); });
    } else if (operation == 4) {
        input << "2 2\n" << matrixLines(first);
        captureOutput(input.str(), []() { transpose(); });
    } else {
        g_last_output = "未知矩阵运算编号";
    }
    return g_last_output.c_str();
}

// 原函数：changeBase()（src/change_base.cpp），输出原始转换文本。
EMSCRIPTEN_KEEPALIVE const char* mv_change_base(const char* number, int inputBase, int outputBase, int letterCase)
{
    ostringstream input;
    input << number << '\n' << inputBase << ' ' << outputBase << ' ' << letterCase << '\n';
    captureOutput(input.str(), []() { changeBase(); });
    return g_last_output.c_str();
}

// 原函数：evaluateExpression()（src/high_pre_com.cpp），输出原始高精度结果文本。
EMSCRIPTEN_KEEPALIVE const char* mv_high_precision(const char* expression)
{
    ostringstream input;
    input << '\n' << expression << '\n';
    captureOutput(input.str(), []() { evaluateExpression(); });
    return g_last_output.c_str();
}

// 原函数：gaussianElimination()（src/sol_lin_equ.cpp），直接传数组，不经过菜单。
EMSCRIPTEN_KEEPALIVE int mv_solve_linear(int n, const double* flatA, const double* b, double* x)
{
    if (n <= 0 || n > 8) {
        g_last_output = "方程规模不在导出接口允许范围内";
        return 0;
    }
    vector<vector<double>> matrix(n, vector<double>(n, 0.0));
    vector<double> rhs(b, b + n);
    vector<double> solution(n, 0.0);
    for (int row = 0; row < n; ++row) {
        for (int column = 0; column < n; ++column) {
            matrix[row][column] = flatA[row * n + column];
        }
    }
    int success = 0;
    captureOutput("", [&]() {
        success = gaussianElimination(n, matrix, rhs, solution) ? 1 : 0;
    });
    if (success) {
        for (int i = 0; i < n; ++i) {
            x[i] = solution[i];
        }
    }
    return success;
}

EMSCRIPTEN_KEEPALIVE const char* mv_last_output()
{
    return g_last_output.c_str();
}

// Separate machine-readable execution trace written only by the generated build
// copies of original algorithms. Original stdout remains unchanged and is shown
// in the raw C++ return panel.
EMSCRIPTEN_KEEPALIVE void mv_trace_emit(const char* line)
{
    if (!line) return;
    g_last_trace += line;
    g_last_trace.push_back('\n');
}

EMSCRIPTEN_KEEPALIVE const char* mv_last_trace()
{
    return g_last_trace.c_str();
}

}  // extern "C"
