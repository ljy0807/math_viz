// diff.cpp：中心差商求导，包含邻域定义域与可分辨步长检查。
#include "diff.h"
#include "def_int.h"

#include <cmath>
#include <iostream>
#include <limits>

using namespace std;

void diff_head() {
    cout << "导数运算" << endl;
    cout << "1. x^2的导数" << endl;
    cout << "2. sin(x)的导数" << endl;
    cout << "3. cos(x)的导数" << endl;
    cout << "4.tan(x)的导数" << endl;
    cout << "5. ln(x)的导数" << endl;
    cout << "6.e^x的导数" << endl;
    cout << "0. 退出" << endl;
    cout << "请输入您的选择：";
}

derivative_result differentiate(double (*func)(double), double x, double h) {
    derivative_result answer;
    if (func == nullptr || !isfinite(x) || !isfinite(h) || !(h > 0.0)) {
        answer.status = DERIVATIVE_INVALID_ARGUMENT;
        return answer;
    }
    double leftPoint = x - h;
    double rightPoint = x + h;
    if (!isfinite(leftPoint) || !isfinite(rightPoint)) {
        answer.status = DERIVATIVE_INVALID_ARGUMENT;
        return answer;
    }
    if (leftPoint == x || rightPoint == x || leftPoint == rightPoint) {
        answer.status = DERIVATIVE_STEP_TOO_SMALL;
        return answer;
    }
    if (!function_defined_on_interval(func, leftPoint, rightPoint)) {
        answer.status = DERIVATIVE_OUTSIDE_DOMAIN;
        return answer;
    }
    double leftValue = func(leftPoint);
    double rightValue = func(rightPoint);
    if (!isfinite(leftValue) || !isfinite(rightValue)) {
        answer.status = DERIVATIVE_OUTSIDE_DOMAIN;
        return answer;
    }
    double denominator = rightPoint - leftPoint;
    if (!isfinite(denominator) || denominator <= 0.0) {
        answer.status = DERIVATIVE_STEP_TOO_SMALL;
        return answer;
    }
    double value = (rightValue - leftValue) / denominator;
    if (!isfinite(value)) {
        answer.status = DERIVATIVE_NONFINITE;
        return answer;
    }
    answer.status = DERIVATIVE_OK;
    answer.value = value;
    answer.leftPoint = leftPoint;
    answer.rightPoint = rightPoint;
    answer.leftValue = leftValue;
    answer.rightValue = rightValue;
    return answer;
}

derivative_result differentiate_by_id(int functionId, double x, double h) {
    double (*func)(double) = integrand_by_id(functionId);
    return differentiate(func, x, h);
}

bool exact_derivative_by_id(int functionId, double x, double& exactOut) {
    if (!isfinite(x)) return false;
    long double lx = static_cast<long double>(x);
    long double val = 0.0L;
    switch (functionId) {
    case 0: val = 2.0L * lx; break;
    case 1: val = cosl(lx); break;
    case 2: val = -sinl(lx); break;
    case 3: {
        if (!function_defined_on_interval(tan_x, x, x)) return false;
        long double c = cosl(lx);
        if (fabsl(c) < 1e-18L) return false;
        val = 1.0L / (c * c);
        break;
    }
    case 4:
        if (x <= 0.0) return false;
        val = 1.0L / lx;
        break;
    case 5:
        val = expl(lx);
        break;
    default:
        return false;
    }
    if (!isfinite(val)) return false;
    exactOut = static_cast<double>(val);
    return isfinite(exactOut);
}

derivative_trace_result differentiate_trace(int functionId, double x, double targetH) {
    derivative_trace_result trace;
    double (*func)(double) = integrand_by_id(functionId);
    trace.target = differentiate(func, x, targetH);
    if (trace.target.status != DERIVATIVE_OK || !func) {
        return trace;
    }
    trace.centerValue = func(x);
    trace.hasExact = exact_derivative_by_id(functionId, x, trace.exactValue);

    // 割线逼近切线：从较大的合法步长逐级收缩至 targetH（保证末帧精确等于 target）。
    double startH = targetH * 16.0;
    if (functionId == 4 && x > 0.0 && startH >= x * 0.85) {
        startH = x * 0.85;
    }
    const int frameCount = 16;
    if (startH > targetH * 1.05) {
        double ratio = pow(targetH / startH, 1.0 / static_cast<double>(frameCount - 1));
        for (int i = 0; i < frameCount; ++i) {
            double hi = (i == frameCount - 1) ? targetH : startH * pow(ratio, static_cast<double>(i));
            derivative_result res = differentiate(func, x, hi);
            if (res.status == DERIVATIVE_OK) {
                derivative_step step;
                step.h = hi;
                step.value = res.value;
                step.leftPoint = res.leftPoint;
                step.rightPoint = res.rightPoint;
                step.leftValue = res.leftValue;
                step.rightValue = res.rightValue;
                step.hasExact = trace.hasExact;
                step.absError = trace.hasExact
                    ? static_cast<double>(fabsl(static_cast<long double>(res.value) - static_cast<long double>(trace.exactValue)))
                    : 0.0;
                trace.frames.push_back(step);
            }
        }
    }
    if (trace.frames.empty()) {
        derivative_step step;
        step.h = targetH;
        step.value = trace.target.value;
        step.leftPoint = trace.target.leftPoint;
        step.rightPoint = trace.target.rightPoint;
        step.leftValue = trace.target.leftValue;
        step.rightValue = trace.target.rightValue;
        step.hasExact = trace.hasExact;
        step.absError = trace.hasExact
            ? static_cast<double>(fabsl(static_cast<long double>(trace.target.value) - static_cast<long double>(trace.exactValue)))
            : 0.0;
        trace.frames.push_back(step);
    }

    // 对数步长误差扫描：展示经典截断误差 O(h^2) 与浮点舍入误差 O(eps/h) 的 V 型曲线。
    if (trace.hasExact) {
        for (int k = 1; k <= 23; ++k) {
            double exponent = -0.5 * static_cast<double>(k); // 1e-0.5 .. 1e-11.5
            double hi = pow(10.0, exponent);
            derivative_result res = differentiate(func, x, hi);
            if (res.status == DERIVATIVE_OK) {
                derivative_sweep_point pt;
                pt.h = hi;
                pt.value = res.value;
                pt.absError = static_cast<double>(fabsl(static_cast<long double>(res.value) - static_cast<long double>(trace.exactValue)));
                trace.errorSweep.push_back(pt);
            }
        }
    }
    return trace;
}

const char* derivative_status_message(int status) {
    switch (status) {
    case DERIVATIVE_OK: return "求导成功";
    case DERIVATIVE_OUTSIDE_DOMAIN: return "错误: 函数在 x 的完整求导邻域内无定义或存在极点，无法求导。";
    case DERIVATIVE_STEP_TOO_SMALL: return "错误: 步长过小，x-h、x 与 x+h 已无法区分，会完全相消。";
    case DERIVATIVE_NONFINITE: return "错误: 求导结果不是有限数（可能发生溢出）。";
    default: return "错误: 请输入有限的 x 与大于 0 的步长 h。";
    }
}

void derivative(double (*func)(double)) {
    double x = 0.0, h = 1e-6;
    cout << "请输入要进行求导的函数的点x: ";
    while (!(cin >> x) || !isfinite(x)) {
        if (cin.eof()) return;
        cout << "输入无效，请输入一个有限的数字: ";
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    cout << "请输入步长h(建议h的取值在1e-6到1e-3之间；过小会发生相消): ";
    while (!(cin >> h) || !isfinite(h) || h <= 0.0) {
        if (cin.eof()) return;
        cout << "输入无效，请输入一个大于零的有限数字: ";
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    derivative_result answer = differentiate(func, x, h);
    if (answer.status != DERIVATIVE_OK) {
        cout << derivative_status_message(answer.status) << endl;
        return;
    }
    cout << "求导结果为: " << answer.value << endl;
}
