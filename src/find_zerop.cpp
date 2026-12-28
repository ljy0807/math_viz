// find_zerop.cpp：二分求根，返回真实迭代轨迹供 CLI 与 Web 共用。
#include "find_zerop.h"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>

using namespace std;

double t1(double x) { return (x + 2.0) * (x - 1.0) * (x - 3.0); }
double t2(double x) { return sin(x); }
double t3(double x) { return exp(x) - 1.0; }
double t4(double x) { return x <= 0.0 ? numeric_limits<double>::quiet_NaN() : log(x); }

double (*zero_function_by_id(int functionId))(double) {
    switch (functionId) {
    case 0: return t1;
    case 1: return t2;
    case 2: return t3;
    case 3: return t4;
    default: return nullptr;
    }
}

int zero_function_id_for(double (*func)(double)) {
    for (int id = 0; id <= 3; ++id) {
        if (zero_function_by_id(id) == func) return id;
    }
    return -1;
}

const char* zero_status_message(int status) {
    switch (status) {
    case ZERO_OK: return "二分法求解成功";
    case ZERO_OUTSIDE_DOMAIN: return "错误: 函数在区间的端点或迭代过程中无定义或取到非有限值。";
    case ZERO_NOT_BRACKETED: return "错误: 函数在区间两端同号（或至少一端没有穿过 x 轴），不能保证区间内存在零点。";
    case ZERO_NOT_CONVERGED: return "警告: 达到最大迭代次数，未能完全收敛。";
    default: return "错误: 请输入有限且满足 a < b 的区间。";
    }
}

zero_result locate_zero(double (*func)(double), double a, double b) {
    zero_result answer;
    if (func == nullptr || !isfinite(a) || !isfinite(b) || !(a < b)) {
        answer.status = ZERO_INVALID_INTERVAL;
        return answer;
    }
    double fa = func(a);
    double fb = func(b);
    if (!isfinite(fa) || !isfinite(fb)) {
        answer.status = ZERO_OUTSIDE_DOMAIN;
        return answer;
    }
    if (fa == 0.0) {
        answer.status = ZERO_OK;
        answer.root = a;
        answer.residual = fa;
        return answer;
    }
    if (fb == 0.0) {
        answer.status = ZERO_OK;
        answer.root = b;
        answer.residual = fb;
        return answer;
    }
    // 用二进制符号位判异号，绝不计算乘积，因而不会下溢成 0 或上溢成 inf。
    if (signbit(fa) == signbit(fb)) {
        answer.status = ZERO_NOT_BRACKETED;
        return answer;
    }
    double left = a, right = b;
    double mid = left, fmid = fa;
    for (int iteration = 0; iteration < MAX_BISECTION_ITERATIONS; ++iteration) {
        // 溢出安全中点与半宽：异号极大区间（如 [-1e308, 1e308]）绝不先计算 right - left。
        double halfWidth = (left < 0.0 && right > 0.0)
            ? (right * 0.5 - left * 0.5)
            : ((right - left) * 0.5);
        mid = (left < 0.0 && right > 0.0)
            ? (left * 0.5 + right * 0.5)
            : (left + halfWidth);
        fmid = func(mid);
        if (!isfinite(fmid)) {
            answer.status = ZERO_OUTSIDE_DOMAIN;
            answer.root = mid;
            answer.residual = fmid;
            answer.iterations = static_cast<int>(answer.steps.size());
            return answer;
        }
        bisection_step step;
        step.left = left;
        step.right = right;
        step.mid = mid;
        step.fmid = fmid;
        double rawWidth = right - left;
        step.width = isfinite(rawWidth) ? rawWidth : (isfinite(halfWidth * 2.0) ? halfWidth * 2.0 : numeric_limits<double>::quiet_NaN());
        answer.steps.push_back(step);
        double scale = max(1.0, max(fabs(left), fabs(right)));
        if (fmid == 0.0 || fabs(halfWidth) <= BISECTION_REL_TOL * scale) {
            answer.status = ZERO_OK;
            answer.root = mid;
            answer.residual = fmid;
            answer.iterations = static_cast<int>(answer.steps.size());
            return answer;
        }
        if (signbit(fa) != signbit(fmid)) {
            right = mid;
            fb = fmid;
        } else {
            left = mid;
            fa = fmid;
        }
    }
    answer.status = ZERO_NOT_CONVERGED;
    answer.root = mid;
    answer.residual = fmid;
    answer.iterations = static_cast<int>(answer.steps.size());
    return answer;
}

void find_zerohead() {
    cout << "==============================================" << endl;
    cout << "         二分法求函数零点工具" << endl;
    cout << "==============================================" << endl;
    cout << "1. (x+2)*(x-1)*(x-3)" << endl;
    cout << "2. sin(x)" << endl;
    cout << "3. exp(x) - 1" << endl;
    cout << "4. ln(x)" << endl;
    cout << "0. 退出" << endl;
    cout << "==============================================" << endl << endl;
}

bool get_valid_input(double& value, const string& prompt) {
    while (true) {
        cout << prompt;
        cin >> value;
        if (cin.good()) {
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            return true;
        }
        if (cin.eof()) return false;
        cout << endl << "错误: 输入无效，请输入一个数字。" << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
}

void find_zero(double (*f)(double)) {
    cout << "请提供一个函数穿过 x 轴的区间 [a, b]。" << endl;
    cout << "这意味着 f(a) 和 f(b) 的值必须异号。" << endl << endl;
    double a = 0.0, b = 0.0;
    if (!get_valid_input(a, "请输入区间左端点 (a): ")) return;
    if (!get_valid_input(b, "请输入区间右端点 (b): ")) return;
    if (a >= b) {
        cout << endl << "错误: 左端点 'a' 必须小于右端点 'b'。" << endl;
        return;
    }
    zero_result answer = locate_zero(f, a, b);
    if (answer.status == ZERO_OUTSIDE_DOMAIN) {
        cout << endl << zero_status_message(answer.status) << endl;
        return;
    }
    if (answer.status == ZERO_NOT_BRACKETED) {
        double fa = f(a);
        double fb = f(b);
        cout << endl << "错误: 函数在该区间内似乎没有穿过 x 轴。" << endl;
        cout << "f(" << a << ") = " << fa << endl;
        cout << "f(" << b << ") = " << fb << endl;
        cout << "请尝试其他区间。" << endl;
        return;
    }
    cout << endl << "--- 计算结果 ---" << endl;
    ostringstream output;
    if (answer.status == ZERO_OK) {
        cout << "成功！在 " << answer.iterations << " 次迭代后收敛。" << endl;
        output << fixed << setprecision(10) << "找到的零点: x = " << answer.root << endl;
        output << "在该点的函数值: f(" << fixed << setprecision(10) << answer.root << ") = "
               << scientific << setprecision(4) << answer.residual << endl;
        cout << output.str();
    } else {
        cout << zero_status_message(answer.status) << " (" << answer.iterations << ")" << endl;
        output << fixed << setprecision(10) << "找到的最佳近似解: x = " << answer.root << endl;
        cout << output.str();
    }
}
