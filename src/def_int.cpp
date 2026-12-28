// def_int.cpp：定积分（中点法）与被积函数的实现
#include "def_int.h"

using namespace std;

void defint_head()
{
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

void def_int(double (*f)(double))
{
    double a, b;
    int n;
    bool valid_input = false;

    while (!valid_input) {
        cout << "请输入下界a、上界b、精度n（建议n小于" << MAX_PRECISION << "）：" << endl;
        cin >> a >> b >> n;

        if (cin.fail()) {
            if (cin.eof()) {
                return;
            }
            cerr << "错误: 输入无效，请输入数值。" << endl;
            cin.clear(); // 恢复 cin 的状态
            cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略无效输入
            continue;
        }

        if (a >= b) {
            cerr << "错误: 下界a必须小于上界b." << endl;
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            continue;
        }

        if (n <= 0) {
            cerr << "错误: 精度n必须大于0." << endl;
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            continue;
        }

        if (n > MAX_PRECISION) {
            cerr << "警告: 精度n设置过大,建议选择小于" << MAX_PRECISION << "的值以获得更好的性能和精度。" << endl;
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            continue;
        }

        valid_input = true;
    }

    double s = 0.0, h = (b - a) / n;
    for (int i = 0; i < n; i++) {
        double x = a + (i + 0.5) * h; // 使用中点
        double fx = f(x);
        if (isnan(fx) || isinf(fx)) {
            cerr << "错误: 函数在给定区间内有未定义值，请重新输入区间和精度。" << endl;
            valid_input = false;
            break;
        }
        s += fx;
    }

    if (valid_input) {
        double result = s * h;
        cout << "结果: " << result << endl;
    }
}

double x2(double x)
{
    return x * x;
}

double sin_x(double x)
{
    return sin(x);
}

double cos_x(double x)
{
    return cos(x);
}

double tan_x(double x)
{
    // 在 tan 的奇点（π/2 + kπ）处返回 NaN/Inf，由 def_int / derivative 统一判为无定义
    return tan(x);
}

double ln_x(double x)
{
    if (x <= 0) {
        return numeric_limits<double>::quiet_NaN(); // x<=0 超出 ln 定义域，传播 NaN
    }
    return log(x);
}

double ex(double x)
{
    return exp(x);
}
