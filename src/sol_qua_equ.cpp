// sol_qua_equ.cpp：一元二次方程稳定求根；核心为纯函数，CLI 只负责交互和格式化。
#include "sol_qua_equ.h"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>

using namespace std;

const char* quadratic_status_message(int status) {
    switch (status) {
    case QUADRATIC_OK: return "求解成功";
    case QUADRATIC_NOT_QUADRATIC: return "输入错误,二次项系数a不能为0";
    case QUADRATIC_NONFINITE_RESULT: return "错误: 方程的根超出当前数值可表示范围。";
    default: return "输入错误,请确保输入为有限的实数系数且a不为0";
    }
}

static bool fits_double(long double value, double& stored) {
    if (!isfinite(value)) {
        return false;
    }
    long double limit = static_cast<long double>(numeric_limits<double>::max());
    if (value > limit || value < -limit) {
        return false;
    }
    stored = static_cast<double>(value);
    return std::isfinite(stored);
}

// CLI 展示格式：常用量级保留 4 位小数，极大或极小根用有效数字科学计数，避免打印数百位无意义数字。
static string display_root(double value) {
    double magnitude = fabs(value);
    ostringstream formatted;
    if (magnitude != 0.0 && (magnitude >= 1e9 || magnitude < 1e-4)) {
        formatted << setprecision(10) << defaultfloat << value;
    } else {
        formatted << fixed << setprecision(4) << value;
    }
    return formatted.str();
}

quadratic_roots quadratic_solve(double a, double b, double c) {
    quadratic_roots answer;
    if (!isfinite(a) || !isfinite(b) || !isfinite(c)) {
        answer.status = QUADRATIC_INVALID_COEFFICIENT;
        return answer;
    }
    if (a == 0.0) {
        answer.status = QUADRATIC_NOT_QUADRATIC;
        return answer;
    }
    // long double 的指数范围在 80 位 x87 与 Emscripten 上足以容纳 double 系数的乘积。
    // 对每个最终根再做 double 范围检查，溢出时明确报错而非打印 inf。
    long double la = static_cast<long double>(a);
    long double lb = static_cast<long double>(b);
    long double lc = static_cast<long double>(c);
    long double discriminant = lb * lb - 4.0L * la * lc;
    if (!isfinite(discriminant)) {
        answer.status = QUADRATIC_NONFINITE_RESULT;
        return answer;
    }
    if (discriminant > 0.0L) {
        long double rootD = sqrtl(discriminant);
        long double q = -0.5L * (lb + copysignl(rootD, lb));
        if (q == 0.0L) {
            answer.status = QUADRATIC_NONFINITE_RESULT;
            return answer;
        }
        long double r1 = q / la;
        long double r2 = lc / q;
        if ((la > 0.0L && r1 < r2) || (la < 0.0L && r1 > r2)) {
            long double swap = r1;
            r1 = r2;
            r2 = swap;
        }
        if (!fits_double(r1, answer.re1) || !fits_double(r2, answer.re2)) {
            answer.status = QUADRATIC_NONFINITE_RESULT;
            return answer;
        }
        answer.kind = QUADRATIC_TWO_DISTINCT_REAL_ROOTS;
        answer.im1 = answer.im2 = 0.0;
    } else if (discriminant == 0.0L) {
        long double root = -lb / (2.0L * la);
        if (!fits_double(root, answer.re1)) {
            answer.status = QUADRATIC_NONFINITE_RESULT;
            return answer;
        }
        answer.kind = QUADRATIC_REPEATED_REAL_ROOT;
        answer.re2 = answer.re1;
        answer.im1 = answer.im2 = 0.0;
    } else {
        long double rootD = sqrtl(-discriminant);
        long double realPart = -lb / (2.0L * la);
        long double imaginaryPart = fabsl(rootD / (2.0L * la));
        if (!fits_double(realPart, answer.re1) || !fits_double(imaginaryPart, answer.im1)) {
            answer.status = QUADRATIC_NONFINITE_RESULT;
            return answer;
        }
        answer.kind = QUADRATIC_TWO_COMPLEX_ROOTS;
        answer.re2 = answer.re1;
        answer.im2 = -answer.im1;
    }
    answer.status = QUADRATIC_OK;
    return answer;
}

quadratic_analysis quadratic_analyze(double a, double b, double c) {
    quadratic_analysis info;
    info.a = a;
    info.b = b;
    info.c = c;
    info.roots = quadratic_solve(a, b, c);
    if (info.roots.status != QUADRATIC_OK) {
        return info;
    }
    long double la = static_cast<long double>(a);
    long double lb = static_cast<long double>(b);
    long double lc = static_cast<long double>(c);
    long double disc = lb * lb - 4.0L * la * lc;
    info.discriminantFinite = fits_double(disc, info.discriminant);
    long double vx = -lb / (2.0L * la);
    long double vy = la * vx * vx + lb * vx + lc;
    info.vertexFinite = fits_double(vx, info.vertexX) && fits_double(vy, info.vertexY);
    // 计算复数残差模 |a*z^2 + b*z + c|
    auto evalRes = [&](double re, double im) -> double {
        long double r = static_cast<long double>(re);
        long double m = static_cast<long double>(im);
        long double z2r = r * r - m * m;
        long double z2i = 2.0L * r * m;
        long double pr = la * z2r + lb * r + lc;
        long double pi = la * z2i + lb * m;
        long double mag = hypotl(pr, pi);
        return isfinite(mag) ? static_cast<double>(mag) : numeric_limits<double>::quiet_NaN();
    };
    info.residual1 = evalRes(info.roots.re1, info.roots.im1);
    info.residual2 = evalRes(info.roots.re2, info.roots.im2);
    return info;
}

void solve_quadratic_equation() {
    cout << "一元二次方程求根" << endl;
    double a = 0.0, b = 0.0, c = 0.0;
    cout << "请分别输入一元二次方程的二次项系数a(a!=0), 一次项系数b, 常数项c:";
    while (!(cin >> a >> b >> c) || a == 0.0 || !isfinite(a) || !isfinite(b) || !isfinite(c)) {
        if (cin.eof()) return;
        bool zeroLeading = !cin.fail() && a == 0.0;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        if (zeroLeading) {
            cout << "输入错误,二次项系数a不能为0\n";
        } else {
            cout << "输入错误,请确保输入为有限的实数且a不为0\n";
        }
        cout << "请分别输入一元二次方程的二次项系数a(a!=0), 一次项系数b, 常数项c:";
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    quadratic_roots roots = quadratic_solve(a, b, c);
    if (roots.status != QUADRATIC_OK) {
        cout << quadratic_status_message(roots.status) << endl;
        return;
    }
    // 只修改独立的 ostringstream，不污染全局 cout 的格式标志。
    if (roots.kind == QUADRATIC_TWO_DISTINCT_REAL_ROOTS) {
        cout << "一元二次方程的解x1=" << display_root(roots.re1) << ", x2=" << display_root(roots.re2) << endl;
    } else if (roots.kind == QUADRATIC_REPEATED_REAL_ROOT) {
        cout << "一元二次方程有两个相同的解x1=x2=" << display_root(roots.re1) << endl;
    } else {
        cout << "一元二次方程有两个虚根" << endl;
        cout << "x1=" << display_root(roots.re1) << "+" << display_root(roots.im1) << "i, "
             << "x2=" << display_root(roots.re2) << "-" << display_root(fabs(roots.im2)) << "i" << endl;
    }
}
