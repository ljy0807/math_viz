// sol_qua_equ.cpp：一元二次方程求根的实现
#include "sol_qua_equ.h"

using namespace std;
void solve_quadratic_equation() {
    cout << "一元二次方程求根" << endl;
    double a, b, c;
    cout << "请分别输入一元二次方程的二次项系数a(a!=0), 一次项系数b, 常数项c:";
    while (!(cin >> a >> b >> c) || a == 0) {
        cin.clear(); // 清除错误标志
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略错误输入
        if(a == 0) {
            cout << "输入错误,二次项系数a不能为0\n";
        } else {
            cout << "输入错误,请确保输入为数字且a不为0\n";
        }
        cout << "请分别输入一元二次方程的二次项系数a(a!=0), 一次项系数b, 常数项c:";
    }
    cin.clear(); // 清除错误标志
    cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略错误输入
    double delta = b * b - 4 * a * c;
    double den = 2 * a; // 提取分母以减少计算量
    cout << fixed << setprecision(4);
    if (delta > 0) {
        double sqrtRoot = sqrt(delta); // 计算一次平方根以减少计算量
        double x1 = (-b + sqrtRoot) / den;
        double x2 = (-b - sqrtRoot) / den;
        cout << "一元二次方程的解x1=" << x1 << ", x2=" << x2 << endl;
    } else if (delta == 0) {
        double x = -b / den;
        cout << "一元二次方程有两个相同的解x1=x2=" << x << endl;
    } else {
        cout << "一元二次方程有两个虚根" << endl;
        double sqrtRoot = sqrt(-delta); // 计算一次平方根以减少计算量
        double realPart = -b / den;
        double imagPart = sqrtRoot / den;
        cout << "x1=" << realPart << "+" << imagPart << "i, "
             << "x2=" << realPart << "-" << imagPart << "i" << endl;
    }
}
