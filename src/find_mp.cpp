// find_mp.cpp：用三分思想求函数极值的实现
#include "find_mp.h"

using namespace std;

void findmp_head()
{
    cout << "函数极值求解" << endl;
    cout << "1. y=x^2-2x+1" << endl;
    cout << "2. y=x^3-3x^2+3x-1" << endl;
    cout << "3. y=x^4-4x^3+6x^2-4x+1" << endl;
    cout << "0. 退出" << endl;
    cout << "请输入您的选择：";
}

void find_extremum(double (*func)(double))
{
    double x_opt, f_opt;
    int find_min = 1; // 1表示寻找最小值，0表示寻找最大值
    // 输入寻找极值的类型（只读一次，再循环校验）
    cout << "请输入寻找极值的类型(1表示最小值,0表示最大值): " << endl;
    while (!(cin >> find_min) || (find_min != 1 && find_min != 0)) {
        if (cin.eof()) {
            return;  // 输入结束，直接返回，避免死循环
        }
        cin.clear(); // 清除错误标志位
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余字符
        cerr << "输入类型无效，请输入1（最小值）或0（最大值）: ";
    }

    // 输入搜索区间 [a, b]（每个数只读一次，再循环校验）
    double a, b;
    cout << "请输入搜索区间[a, b]: " << endl;
    while (!(cin >> a >> b) || !(a < b)) {
        if (cin.eof()) {
            return;
        }
        cin.clear(); // 清除错误标志位
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余字符
        cerr << "输入区间无效，请输入有效的搜索区间 [a, b]，其中 a < b: ";
    }

    // 闭区间上的全局最值：先等距采样定位到最优网格点，再在其邻域内用黄金分割细化，
    // 这样单调函数、凸函数都能正确取到端点或内部最值点。
    auto better = [find_min](double x, double y) {
        return find_min == 1 ? x < y : x > y;
    };
    const int samples = 2000;
    double bestX = a;
    double bestF = func(a);
    if (!isfinite(bestF)) {
        cout << "错误: 函数在区间内存在无定义点。" << endl;
        return;
    }
    int bestIndex = 0;
    for (int i = 0; i <= samples; i++) {
        double x = a + (b - a) * i / samples;
        double fx = func(x);
        if (!isfinite(fx)) {
            cout << "错误: 函数在区间内存在无定义点。" << endl;
            return;
        }
        if (better(fx, bestF)) {
            bestF = fx;
            bestX = x;
            bestIndex = i;
        }
    }

    double left = a + (b - a) * max(0, bestIndex - 1) / samples;
    double right = a + (b - a) * min(samples, bestIndex + 1) / samples;
    const double ratio = (sqrt(5.0) - 1.0) / 2.0;
    double x1 = right - ratio * (right - left);
    double x2 = left + ratio * (right - left);
    double f1 = func(x1);
    double f2 = func(x2);
    for (int iter = 0; iter < 200 && right - left > 1e-12; iter++) {
        bool moveLeft = (find_min == 1) ? (f1 < f2) : (f1 > f2);
        if (moveLeft) {
            right = x2;
            x2 = x1;
            f2 = f1;
            x1 = right - ratio * (right - left);
            f1 = func(x1);
        } else {
            left = x1;
            x1 = x2;
            f1 = f2;
            x2 = left + ratio * (right - left);
            f2 = func(x2);
        }
    }
    double refinedX = (left + right) * 0.5;
    double refinedF = func(refinedX);
    if (isfinite(refinedF) && better(refinedF, bestF)) {
        bestX = refinedX;
        bestF = refinedF;
    }

    x_opt = bestX;
    f_opt = bestF;
    cout << "极值点为：" << x_opt << endl;
    cout << "极值值为：" << f_opt << endl;
}

double f(double x)
{
    return x * x - 2 * x + 1;
}

double g(double x)
{
    return x * x * x - 3 * x * x + 3 * x - 1;
}

double h(double x)
{
    return x * x * x * x - 4 * x * x * x + 6 * x * x - 4 * x + 1;
}
