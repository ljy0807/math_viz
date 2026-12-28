// diff.cpp：用中心差商求导的实现
#include "diff.h"

using namespace std;
void diff_head(){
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
void derivative(double (*func)(double)) {
    double x;
    double h = 1e-6;
    cout << "请输入要进行求导的函数的点x: ";
    while (!(cin >> x)) {
        if (cin.eof()) {
            return;
        }
        cout << "输入无效，请输入一个数字: ";
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    cout << "请输入步长h(步长越小,误差越小,但计算时间越长,建议h的取值在1e-6到1e-3之间): ";
    while (!(cin >> h) || h <= 0) {
        if (cin.eof()) {
            return;
        }
        cout << "输入无效，请输入一个大于零的数字: ";
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    double leftValue = func(x - h);
    double rightValue = func(x + h);
    if (!isfinite(leftValue) || !isfinite(rightValue)) {
        cout << "错误: 函数在 x 附近无定义（超出定义域或出现无穷值），无法求导。" << endl;
        return;
    }
    double result = (rightValue - leftValue) / (2 * h);
    if (!isfinite(result)) {
        cout << "错误: 求导结果无效（可能步长过小导致相消或函数值溢出）。" << endl;
        return;
    }
    cout << "求导结果为: " << result << endl;
}
