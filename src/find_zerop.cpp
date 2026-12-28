// find_zerop.cpp：二分法求函数零点的实现
#include "find_zerop.h"

using namespace std;

void find_zerohead()
{
    cout << "==============================================" << endl;
    cout << "         二分法求函数零点工具" << endl;
    cout << "==============================================" << endl;
    cout << "1. (x+2)*(x-1)*(x-3)" << endl;
    cout << "2. sin(x)" << endl;
    cout << "3. exp(x) - 1" << endl;
    cout << "4. ln(x)" << endl;
    cout << "0. 退出" << endl;
    cout << "==============================================" << endl
         << endl;
}
bool get_valid_input(double &value, const string &prompt)
{
    while (1)
    {
        cout << prompt;
        cin >> value;
        if (cin.good())
        {
            cin.clear();                                         // 清除错误标志
            cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余输入
            return true;
        }
        else
        {
            if (cin.eof())
            {
                return false; // 输入已结束，由调用方直接返回
            }
            cout << endl
                 << "错误: 输入无效，请输入一个数字。" << endl;
            cin.clear();                                         // 清除错误标志
            cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余输入
        }
    }
}

void find_zero(double (*f)(double))
{
    double a, b;
    bool input_ok;

    cout << "请提供一个函数穿过 x 轴的区间 [a, b]。" << endl;
    cout << "这意味着 f(a) 和 f(b) 的值必须异号。" << endl
         << endl;

    input_ok = get_valid_input(a, "请输入区间左端点 (a): ");
    if (!input_ok)
    {
        return;
    }

    input_ok = get_valid_input(b, "请输入区间右端点 (b): ");
    if (!input_ok)
    {
        return;
    }

    if (a >= b)
    {
        cout << endl
             << "错误: 左端点 'a' 必须小于右端点 'b'。" << endl;
        return;
    }

    double fa = f(a);
    double fb = f(b);

    if (isnan(fa) || isnan(fb))
    {
        cout << endl
             << "错误: 函数在区间的某个端点 (a 或 b) 处无定义。" << endl;
        return;
    }

    if (fa * fb > 0)
    {
        cout << endl
             << "错误: 函数在该区间内似乎没有穿过 x 轴。" << endl;
        cout << "f(" << a << ") = " << fa << endl;
        cout << "f(" << b << ") = " << fb << endl;
        cout << "请尝试其他区间。" << endl;
        return;
    }

    double root;
    double mid, fmid;
    const double tol_x = 1e-8;
    const double tol_f = 1e-12;
    const int max_iter = 100;
    int iter;

    for (iter = 0; iter < max_iter; ++iter)
    {
        mid = (a + b) / 2.0;
        fmid = f(mid);if (fabs(b - a) < tol_x || fabs(fmid) < tol_f)
{
    root = mid;
    break;
}
if (fa == 0)
{
    root = a;
    break;
}
if (fb == 0)
{
    root = b;
    break;
}

        if (fa * fmid < 0)
        {
            b = mid;
            fb = fmid;
        }
        else
        {
            a = mid;
            fa = fmid;
        }
    }

    cout << endl
         << "--- 计算结果 ---" << endl;
    if (iter < max_iter)
    {
        cout << "成功！在 " << iter + 1 << " 次迭代后收敛。" << endl;
        cout << "找到的零点: x = " << fixed << setprecision(10) << root << endl;
        cout << "在该点的函数值: f(" << root << ") = " << fixed << setprecision(2) << f(root) << endl;
    }
    else
    {
        cout << "警告: 达到最大迭代次数 (" << max_iter << ")，未能完全收敛。" << endl;
        cout << "找到的最佳近似解: x = " << fixed << setprecision(10) << mid << endl;
    }
}

double t1(double x)
{
    return (x + 2) * (x - 1) * (x - 3);
}
double t2(double x)
{
    return sin(x);
}
double t3(double x)
{
    return exp(x) - 1;
}
double t4(double x)
{
    return log(x);
}
