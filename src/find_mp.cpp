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
    double tol = 1e-6; // 增加容差值
    int find_min = 1; // 1表示寻找最小值，0表示寻找最大值
    // 输入寻找极值的类型
    cout << "请输入寻找极值的类型(1表示最小值,0表示最大值): " << endl;
    cin >> find_min;
    while (!(cin >> find_min) || (find_min != 1 && find_min != 0)) {
    cin.clear(); // 清除错误标志位
    cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余字符
    cerr << "输入类型无效，请输入1（最小值）或0（最大值）: ";
}

    // 输入搜索区间 [a, b]
    double a, b;
    cout << "请输入搜索区间[a, b]: " << endl;
    cin >> a >> b; // 修正输入操作符
    // 检查输入是否有效
    while (!(cin >> a >> b) || (a >= b)) {
    cin.clear(); // 清除错误标志位
    cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余字符
    cerr << "输入区间无效，请输入有效的搜索区间 [a, b]，其中 a < b: ";
}

    double mid, f_mid, f_left, f_right;
    double left = a;
    double right = b;
    f_left = func(left);
    f_right = func(right);
    int iteration_limit = 1000; // 设置最大迭代次数以防止无限循环
    int iteration_count = 0;
    while (fabs(right - left) > tol && iteration_count < iteration_limit)
    {
        mid = (left + right) * 0.5;
        double delta = (right - left) * 0.05; // 动态调整步长
        double new_left = mid - delta;
        double new_right = mid + delta;
        f_mid = func(mid);
        // 如果新的边界与旧的边界不同，则重新计算函数值
        if (new_left >= left && new_left <= right)
        {
            f_left = func(new_left);
        }
        if (new_right >= left && new_right <= right)
        {
            f_right = func(new_right);
        }
        if (find_min == 1)
        {
            if (f_left < f_mid)
            {
                right = mid; // 更新right
            }
            else if (f_right < f_mid)
            {
                left = mid; // 更新left
            }
            else
            {
                // 确保区间收缩
                if (fabs(f_left - f_mid) < fabs(f_right - f_mid))
                {
                    right = new_right;
                }
                else
                {
                    left = new_left;
                }
            }
        }
        else
        {
            if (f_left > f_mid)
            {
                right = mid; // 更新right
            }
            else if (f_right > f_mid)
            {
                left = mid; // 更新left
            }
            else
            {
                // 确保区间收缩
                if (fabs(f_left - f_mid) > fabs(f_right - f_mid))
                {
                    right = new_right;
                }
                else
                {
                    left = new_left;
                }
            }
        }
        iteration_count++;
    }
    x_opt = (left + right) * 0.5;
    f_opt = func(x_opt);
    // 检查是否找到有效极值点
    if (iteration_count < iteration_limit)
    {
        cout << "极值点为：" << x_opt << endl;
        cout << "极值值为：" << f_opt << endl;
    }
    else
    {
        cout << "在给定区间内未找到有效的极值点或达到最大迭代次数" << endl;
    }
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
