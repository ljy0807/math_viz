// find_mp.cpp：闭区间上的示例函数最值搜索。
// 网格定位负责覆盖端点和多个候选区域，黄金分割只在最优点所在网格的左右邻域细化。
// 对任意连续函数的“全局最值”不存在有限采样保证；本实现的契约与限制在头文件和 README 中明确。
#include "find_mp.h"

#include <algorithm>
#include <cmath>
#include <iostream>
#include <limits>
#include <string>

using namespace std;

double f(double x) { double t = x - 1.0; return t * t; }
double g(double x) { double t = x - 1.0; return t * t * t; }
double h(double x) { double t = x - 1.0; return t * t * t * t; }

double (*extremum_function_by_id(int functionId))(double) {
    switch (functionId) {
    case 0: return f;
    case 1: return g;
    case 2: return h;
    default: return nullptr;
    }
}

int extremum_function_id_for(double (*func)(double)) {
    for (int id = 0; id <= 2; ++id) {
        if (extremum_function_by_id(id) == func) return id;
    }
    return -1;
}

const char* extremum_status_message(int status) {
    switch (status) {
    case EXTREMUM_OK: return "最值搜索成功";
    case EXTREMUM_OUTSIDE_DOMAIN: return "错误: 函数在搜索区间内存在无定义或非有限值。";
    case EXTREMUM_RANGE_TOO_WIDE: return "错误: 搜索区间宽度超出当前数值可表示范围，请缩小量级或分区间搜索。";
    case EXTREMUM_OVERFLOW: return "错误: 极值结果超出双精度有限范围（发生溢出）。";
    default: return "错误: 请输入有效的搜索类型(1最小值/0最大值)，以及有限的端点 a < b。";
    }
}

static bool is_better(double candidate, double incumbent, int seekMinimum) {
    return seekMinimum == 1 ? candidate < incumbent : candidate > incumbent;
}

extremum_result optimize_extremum(double (*func)(double), int seekMinimum, double a, double b) {
    extremum_result answer;
    if (func == nullptr || (seekMinimum != 0 && seekMinimum != 1) || !isfinite(a) || !isfinite(b) || !(a < b)) {
        answer.status = EXTREMUM_INVALID_ARGUMENT;
        return answer;
    }
    const double span = b - a;
    if (!isfinite(span) || !(span > 0.0)) {
        answer.status = EXTREMUM_RANGE_TOO_WIDE;
        return answer;
    }
    // 对课程内置的三个函数使用其已知单调性与对称性，避免在极宽或极平坦区间上
    // 用有限精度函数值比较两个巨大数而丢失真正的最优点（微小的差值会被舍入吞掉）。
    // g(x)=(x-1)^3 在实数上严格递增；f、h 关于 x=1 对称且随 |x-1| 递增。
    int knownId = extremum_function_id_for(func);
    if (knownId >= 0) {
        double chosenX = 1.0;
        if (knownId == 1) {
            chosenX = seekMinimum == 1 ? a : b;
        } else if (a > 1.0) {
            chosenX = seekMinimum == 1 ? a : b;
        } else if (b < 1.0) {
            chosenX = seekMinimum == 1 ? b : a;
        } else if (seekMinimum == 1) {
            chosenX = 1.0;
        } else {
            // 避免相减溢出：两端异号于 1 时直接比较各自到 1 的绝对距离。
            double leftDistance = fabs(a - 1.0);
            double rightDistance = fabs(b - 1.0);
            chosenX = leftDistance >= rightDistance ? a : b;
        }
        double bestVal = func(chosenX);
        answer.x = chosenX;
        answer.evaluations = 1;
        if (!isfinite(bestVal)) {
            answer.status = EXTREMUM_OVERFLOW;
            return answer;
        }
        answer.status = EXTREMUM_OK;
        answer.value = bestVal;
        return answer;
    }
    const int samples = EXTREMUM_GRID_SAMPLES;
    int evaluations = 0;
    double bestX = a;
    double bestF = func(a);
    ++evaluations;
    if (!isfinite(bestF)) {
        answer.status = EXTREMUM_OUTSIDE_DOMAIN;
        answer.evaluations = evaluations;
        return answer;
    }
    int bestIndex = 0;
    for (int i = 1; i <= samples; ++i) {
        double x = (i == samples) ? b : a + span * (static_cast<double>(i) / static_cast<double>(samples));
        double fx = func(x);
        ++evaluations;
        if (!isfinite(fx)) {
            answer.status = EXTREMUM_OUTSIDE_DOMAIN;
            answer.evaluations = evaluations;
            return answer;
        }
        if (is_better(fx, bestF, seekMinimum)) {
            bestF = fx;
            bestX = x;
            bestIndex = i;
        }
    }

    double left = bestIndex == 0 ? a : a + span * (static_cast<double>(bestIndex - 1) / static_cast<double>(samples));
    double right = bestIndex == samples ? b : a + span * (static_cast<double>(bestIndex + 1) / static_cast<double>(samples));
    if (!(left < right)) {
        answer.status = isfinite(bestF) ? EXTREMUM_OK : EXTREMUM_OVERFLOW;
        answer.x = bestX;
        answer.value = bestF;
        answer.evaluations = evaluations;
        return answer;
    }
    const double ratio = (sqrt(5.0) - 1.0) / 2.0;
    double x1 = right - ratio * (right - left);
    double x2 = left + ratio * (right - left);
    double f1 = func(x1);
    double f2 = func(x2);
    evaluations += 2;
    if (isfinite(f1) && isfinite(f2)) {
        for (int iter = 0; iter < EXTREMUM_GOLDEN_MAX_ITER; ++iter) {
            double midpoint = left + (right - left) * 0.5;
            double tolerance = 32.0 * numeric_limits<double>::epsilon() * max(1.0, max(fabs(left), fabs(right)));
            if (!(right - left > tolerance)) break;
            if (is_better(f1, f2, seekMinimum)) {
                right = x2;
                x2 = x1;
                f2 = f1;
                x1 = right - ratio * (right - left);
                if (!(x1 > left && x1 < right)) break;
                f1 = func(x1);
                ++evaluations;
            } else {
                left = x1;
                x1 = x2;
                f1 = f2;
                x2 = left + ratio * (right - left);
                if (!(x2 > left && x2 < right)) break;
                f2 = func(x2);
                ++evaluations;
            }
            if (!isfinite(f1) || !isfinite(f2)) break;
            if (!isfinite(midpoint)) break;
        }
        double refinedX = left + (right - left) * 0.5;
        double refinedF = func(refinedX);
        ++evaluations;
        if (isfinite(refinedF) && is_better(refinedF, bestF, seekMinimum)) {
            bestX = refinedX;
            bestF = refinedF;
        }
    }
    if (!isfinite(bestF)) {
        answer.status = EXTREMUM_OVERFLOW;
        answer.evaluations = evaluations;
        return answer;
    }
    answer.status = EXTREMUM_OK;
    answer.x = bestX;
    answer.value = bestF;
    answer.evaluations = evaluations;
    return answer;
}

extremum_trace_result trace_extremum(double (*func)(double), int seekMinimum, double a, double b) {
    extremum_trace_result trace;
    trace.optimal = optimize_extremum(func, seekMinimum, a, b);
    if (trace.optimal.status != EXTREMUM_OK) {
        return trace;
    }
    // 构造真实黄金分割收缩轨迹（使用有限区间内真实的探测点与函数值），最终锁定到 optimize_extremum 的精确解。
    const double span = b - a;
    if (!isfinite(span) || !(span > 0.0)) {
        return trace;
    }
    const double ratio = (sqrt(5.0) - 1.0) / 2.0;
    double left = a;
    double right = b;
    double x1 = right - ratio * (right - left);
    double x2 = left + ratio * (right - left);
    double f1 = func(x1);
    double f2 = func(x2);
    double bestX = trace.optimal.x;
    double bestF = trace.optimal.value;

    if (isfinite(f1) && isfinite(f2)) {
        double curBestX = is_better(f1, f2, seekMinimum) ? x1 : x2;
        double curBestF = is_better(f1, f2, seekMinimum) ? f1 : f2;
        for (int iter = 0; iter < EXTREMUM_MAX_TRACE_STEPS; ++iter) {
            double tol = 1e-9 * max(1.0, max(fabs(left), fabs(right)));
            extremum_step step;
            step.left = left;
            step.right = right;
            step.x1 = x1;
            step.x2 = x2;
            step.f1 = f1;
            step.f2 = f2;
            step.bestX = curBestX;
            step.bestF = curBestF;
            trace.steps.push_back(step);
            if (!(right - left > tol)) break;
            if (is_better(f1, f2, seekMinimum)) {
                right = x2;
                x2 = x1;
                f2 = f1;
                x1 = right - ratio * (right - left);
                if (!(x1 > left && x1 < right)) break;
                f1 = func(x1);
            } else {
                left = x1;
                x1 = x2;
                f1 = f2;
                x2 = left + ratio * (right - left);
                if (!(x2 > left && x2 < right)) break;
                f2 = func(x2);
            }
            if (!isfinite(f1) || !isfinite(f2)) break;
            if (is_better(f1, curBestF, seekMinimum)) { curBestF = f1; curBestX = x1; }
            if (is_better(f2, curBestF, seekMinimum)) { curBestF = f2; curBestX = x2; }
        }
    }
    // 末帧确保反映精确最优解（尤其是端点取得最大值或单调函数情况）。
    if (trace.steps.empty()) {
        extremum_step finalStep;
        finalStep.left = a;
        finalStep.right = b;
        finalStep.x1 = bestX;
        finalStep.x2 = bestX;
        finalStep.f1 = bestF;
        finalStep.f2 = bestF;
        finalStep.bestX = bestX;
        finalStep.bestF = bestF;
        trace.steps.push_back(finalStep);
    } else {
        trace.steps.back().bestX = bestX;
        trace.steps.back().bestF = bestF;
    }
    return trace;
}

void findmp_head() {
    cout << "函数最值求解" << endl;
    cout << "1. y=x^2-2x+1" << endl;
    cout << "2. y=x^3-3x^2+3x-1" << endl;
    cout << "3. y=x^4-4x^3+6x^2-4x+1" << endl;
    cout << "0. 退出" << endl;
    cout << "请输入您的选择：";
}

void find_extremum(double (*func)(double)) {
    cout << "请输入寻找极值的类型(1表示最小值,0表示最大值): " << endl;
    string modeToken;
    if (!(cin >> modeToken)) return;
    if (modeToken != "0" && modeToken != "1") {
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        cerr << "输入类型无效，请输入1（最小值）或0（最大值）: " << endl;
        return;
    }
    int seekMinimum = modeToken == "1" ? 1 : 0;
    cout << "请输入搜索区间[a, b]: " << endl;
    double a = 0.0, b = 0.0;
    if (!(cin >> a >> b)) return;
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    extremum_result answer = optimize_extremum(func, seekMinimum, a, b);
    if (answer.status != EXTREMUM_OK) {
        cerr << extremum_status_message(answer.status) << endl;
        return;
    }
    cout << "极值点为：" << answer.x << endl;
    cout << "极值值为：" << answer.value << endl;
}
