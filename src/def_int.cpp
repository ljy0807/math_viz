// def_int.cpp：定积分（中点法）与六个被积函数。核心是纯函数。
#include "def_int.h"
#include "e.h"

#include <algorithm>
#include <cmath>
#include <iostream>
#include <limits>
#include <string>

using namespace std;

void defint_head() {
    cout << "定积分运算" << endl;
    cout << "1. x^2的定积分" << endl;
    cout << "2. sin(x)的定积分" << endl;
    cout << "3. cos(x)的定积分" << endl;
    cout << "4. tan(x)的定积分" << endl;
    cout << "5. ln(x)的定积分" << endl;
    cout << "6. e^x的定积分" << endl;
    cout << "0. 退出" << endl;
    cout << "请输入您的选择：";
}

double x2(double x) { return x * x; }
double sin_x(double x) { return sin(x); }
double cos_x(double x) { return cos(x); }

double tan_x(double x) {
    return tan(x);
}

double ln_x(double x) {
    if (x <= 0.0) {
        return numeric_limits<double>::quiet_NaN();
    }
    return log(x);
}

double ex(double x) { return exp(x); }

double (*integrand_by_id(int functionId))(double) {
    switch (functionId) {
    case 0: return x2;
    case 1: return sin_x;
    case 2: return cos_x;
    case 3: return tan_x;
    case 4: return ln_x;
    case 5: return ex;
    default: return nullptr;
    }
}

int integrand_id_for(double (*func)(double)) {
    for (int id = 0; id <= MAX_INTEGRAND_ID; ++id) {
        if (integrand_by_id(id) == func) {
            return id;
        }
    }
    return -1;
}

static bool is_near_tan_pole(long double value) {
    const long double pi = acosl(-1.0L);
    const long double halfPi = pi / 2.0L;
    long double nearestK = roundl((value - halfPi) / pi);
    long double nearestPole = halfPi + nearestK * pi;
    long double tol = 8.0L * static_cast<long double>(numeric_limits<double>::epsilon()) * max(1.0L, fabsl(value));
    return fabsl(value - nearestPole) <= tol;
}

static bool has_tan_pole(double lo, double hi) {
    if (!(lo < hi) || !isfinite(lo) || !isfinite(hi)) {
        return true;
    }
    const long double pi = acosl(-1.0L);
    const long double halfPi = pi / 2.0L;
    const long double a = static_cast<long double>(lo);
    const long double b = static_cast<long double>(hi);
    if (fabsl(a) > 1e12L || fabsl(b) > 1e12L) {
        return true;
    }
    if (is_near_tan_pole(a) || is_near_tan_pole(b)) {
        return true;
    }
    if (b - a >= pi) {
        return true;
    }
    // 使用 ceill 定位 >= a 的第一个极点 π/2 + kπ，堵死左端点接近 -π/2 的漏检。
    long double k = ceill((a - halfPi) / pi);
    long double pole = halfPi + k * pi;
    return pole <= b;
}

static double safe_step_size(double a, double b, int n) {
    double diff = b - a;
    if (isfinite(diff) && diff > 0.0) {
        return diff / static_cast<double>(n);
    }
    return (b / static_cast<double>(n)) - (a / static_cast<double>(n));
}

bool function_defined_on_interval(double (*func)(double), double lo, double hi) {
    if (!isfinite(lo) || !isfinite(hi) || !(lo <= hi)) {
        return false;
    }
    if (func == ln_x) {
        return lo > 0.0;
    }
    if (func == tan_x) {
        return !has_tan_pole(lo, hi);
    }
    return func != nullptr;
}

const char* integration_status_message(int status) {
    switch (status) {
    case INTEGRAL_OK: return "积分计算成功";
    case INTEGRAL_OUTSIDE_DOMAIN: return "错误: 被积函数在整个积分区间上没有定义（例如 ln 的负半轴或 tan 的极点）。";
    case INTEGRAL_NONFINITE: return "错误: 积分过程出现未定义值或数值溢出，无法给出有限结果。";
    default: return "错误: 请输入有限下界、上界且 a < b，精度 n 必须为 1 到 10000000 的整数。";
    }
}

integration_result integrate_midpoint(double (*func)(double), double a, double b, int n) {
    integration_result result;
    if (!isfinite(a) || !isfinite(b) || !(a < b) || n <= 0 || n > MAX_PRECISION || func == nullptr) {
        result.status = INTEGRAL_INVALID_ARGUMENT;
        return result;
    }
    if (!function_defined_on_interval(func, a, b)) {
        result.status = INTEGRAL_OUTSIDE_DOMAIN;
        return result;
    }
    double h = safe_step_size(a, b, n);
    if (!isfinite(h) || !(h > 0.0)) {
        result.status = INTEGRAL_INVALID_ARGUMENT;
        return result;
    }
    double sum = 0.0;
    double compensation = 0.0;
    for (int i = 0; i < n; ++i) {
        double x = a + (static_cast<double>(i) + 0.5) * h;
        if (!(x > a && x < b)) {
            result.status = INTEGRAL_INVALID_ARGUMENT;
            return result;
        }
        double fx = func(x);
        if (!isfinite(fx)) {
            result.status = INTEGRAL_NONFINITE;
            return result;
        }
        // 先乘步长再做 Kahan 补偿累加，兼顾防溢出与大 n 精度。
        double scaled = fx * h;
        if (!isfinite(scaled) || !isfinite(sum + scaled)) {
            result.status = INTEGRAL_NONFINITE;
            return result;
        }
        double y = scaled - compensation;
        double t = sum + y;
        compensation = (t - sum) - y;
        sum = t;
    }
    if (!isfinite(sum)) {
        result.status = INTEGRAL_NONFINITE;
        return result;
    }
    result.status = INTEGRAL_OK;
    result.value = sum;
    result.effectiveN = n;
    return result;
}

integration_result integrate_trapezoid(double (*func)(double), double a, double b, int n) {
    integration_result result;
    if (!isfinite(a) || !isfinite(b) || !(a < b) || n <= 0 || n > MAX_PRECISION || func == nullptr) {
        result.status = INTEGRAL_INVALID_ARGUMENT;
        return result;
    }
    if (!function_defined_on_interval(func, a, b)) {
        result.status = INTEGRAL_OUTSIDE_DOMAIN;
        return result;
    }
    double h = safe_step_size(a, b, n);
    if (!isfinite(h) || !(h > 0.0)) {
        result.status = INTEGRAL_INVALID_ARGUMENT;
        return result;
    }
    double fa = func(a);
    double fb = func(b);
    if (!isfinite(fa) || !isfinite(fb)) {
        result.status = INTEGRAL_NONFINITE;
        return result;
    }
    double sum = 0.5 * (fa * h + fb * h);
    if (!isfinite(sum)) {
        result.status = INTEGRAL_NONFINITE;
        return result;
    }
    double compensation = 0.0;
    for (int i = 1; i < n; ++i) {
        double x = a + static_cast<double>(i) * h;
        double fx = func(x);
        if (!isfinite(fx)) {
            result.status = INTEGRAL_NONFINITE;
            return result;
        }
        double scaled = fx * h;
        if (!isfinite(scaled) || !isfinite(sum + scaled)) {
            result.status = INTEGRAL_NONFINITE;
            return result;
        }
        double y = scaled - compensation;
        double t = sum + y;
        compensation = (t - sum) - y;
        sum = t;
    }
    if (!isfinite(sum)) {
        result.status = INTEGRAL_NONFINITE;
        return result;
    }
    result.status = INTEGRAL_OK;
    result.value = sum;
    result.effectiveN = n;
    return result;
}

integration_result integrate_simpson(double (*func)(double), double a, double b, int n) {
    integration_result result;
    if (!isfinite(a) || !isfinite(b) || !(a < b) || n <= 0 || n > MAX_PRECISION || func == nullptr) {
        result.status = INTEGRAL_INVALID_ARGUMENT;
        return result;
    }
    if (!function_defined_on_interval(func, a, b)) {
        result.status = INTEGRAL_OUTSIDE_DOMAIN;
        return result;
    }
    // Simpson 要求偶数划分数；若传入奇数则向上调整为偶数并在 effectiveN 中明确告知。
    int evenN = (n % 2 == 0) ? n : (n + 1);
    if (evenN > MAX_PRECISION) evenN = n - 1;
    if (evenN < 2) evenN = 2;
    double h = safe_step_size(a, b, evenN);
    if (!isfinite(h) || !(h > 0.0)) {
        result.status = INTEGRAL_INVALID_ARGUMENT;
        return result;
    }
    double hThird = h / 3.0;
    double fa = func(a);
    double fb = func(b);
    if (!isfinite(fa) || !isfinite(fb)) {
        result.status = INTEGRAL_NONFINITE;
        return result;
    }
    double sum = (fa + fb) * hThird;
    double compensation = 0.0;
    for (int i = 1; i < evenN; ++i) {
        double x = a + static_cast<double>(i) * h;
        double fx = func(x);
        if (!isfinite(fx)) {
            result.status = INTEGRAL_NONFINITE;
            return result;
        }
        double weight = (i % 2 == 0) ? 2.0 : 4.0;
        double scaled = fx * (weight * hThird);
        if (!isfinite(scaled) || !isfinite(sum + scaled)) {
            result.status = INTEGRAL_NONFINITE;
            return result;
        }
        double y = scaled - compensation;
        double t = sum + y;
        compensation = (t - sum) - y;
        sum = t;
    }
    if (!isfinite(sum)) {
        result.status = INTEGRAL_NONFINITE;
        return result;
    }
    result.status = INTEGRAL_OK;
    result.value = sum;
    result.effectiveN = evenN;
    return result;
}

bool exact_integral_reference(int functionId, double a, double b, double& exactOut) {
    if (!isfinite(a) || !isfinite(b) || !(a < b)) {
        return false;
    }
    double (*func)(double) = integrand_by_id(functionId);
    if (!func || !function_defined_on_interval(func, a, b)) {
        return false;
    }
    long double la = static_cast<long double>(a);
    long double lb = static_cast<long double>(b);
    long double val = 0.0L;
    switch (functionId) {
    case 0: // ∫x² dx = x³/3
        val = (lb * lb * lb - la * la * la) / 3.0L;
        break;
    case 1: // ∫sin x dx = -cos x
        val = cosl(la) - cosl(lb);
        break;
    case 2: // ∫cos x dx = sin x
        val = sinl(lb) - sinl(la);
        break;
    case 3: // ∫tan x dx = -ln|cos x|
        val = logl(fabsl(cosl(la))) - logl(fabsl(cosl(lb)));
        break;
    case 4: // ∫ln x dx = x ln x - x
        val = (lb * logl(lb) - lb) - (la * logl(la) - la);
        break;
    case 5: // ∫e^x dx = e^x
        val = expl(lb) - expl(la);
        break;
    default:
        return false;
    }
    if (!isfinite(val)) {
        return false;
    }
    exactOut = static_cast<double>(val);
    return isfinite(exactOut);
}

integration_slice integration_slice_at(double (*func)(double), double a, double b, int n, int index) {
    integration_slice slice;
    if (!isfinite(a) || !isfinite(b) || !(a < b) || n <= 0 || n > MAX_PRECISION || index < 0 || index >= n || func == nullptr) {
        return slice;
    }
    if (!function_defined_on_interval(func, a, b)) {
        slice.status = INTEGRAL_OUTSIDE_DOMAIN;
        return slice;
    }
    double h = safe_step_size(a, b, n);
    double x = a + (static_cast<double>(index) + 0.5) * h;
    if (!isfinite(h) || !(h > 0.0) || !(x > a && x < b)) {
        return slice;
    }
    double fx = func(x);
    if (!isfinite(fx)) {
        slice.status = INTEGRAL_NONFINITE;
        return slice;
    }
    slice.status = INTEGRAL_OK;
    slice.x = x;
    slice.width = h;
    slice.value = fx;
    return slice;
}

void def_int(double (*f)(double)) {
    while (true) {
        cout << "请输入下界a、上界b、精度n（建议n小于" << MAX_PRECISION << "）：" << endl;
        double a = 0.0, b = 0.0;
        string token;
        if (!(cin >> a >> b >> token)) {
            return;
        }
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        int n = 0;
        bool integerOk = parse_positive_integer(token, n);
        integration_result result = integrate_midpoint(f, a, b, integerOk ? n : 0);
        if (result.status == INTEGRAL_OK) {
            cout << "结果: " << result.value << endl;
            return;
        }
        cerr << integration_status_message(result.status) << endl;
        if (result.status == INTEGRAL_NONFINITE) {
            return;
        }
    }
}
