// sol_qua_equ.cpp：一元二次方程求根的实现
#include "sol_qua_equ.h"

using namespace std;
void solve_quadratic_equation() {
    cout << "一元二次方程求根" << endl;
    double a, b, c;
    cout << "请分别输入一元二次方程的二次项系数a(a!=0), 一次项系数b, 常数项c:";
    while (!(cin >> a >> b >> c) || a == 0) {
        if (cin.eof()) {
            return;
        }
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
    // 保存并恢复输出格式，避免 fixed/setprecision 影响后续模块的输出
    ios::fmtflags oldFlags = cout.flags();
    streamsize oldPrecision = cout.precision();
    cout << fixed << setprecision(4);
    if (delta > 0) {
        double sqrtRoot = sqrt(delta); // 计算一次平方根以减少计算量
        // 数值稳定的求根公式：q = -0.5*(b + sign(b)*sqrt(delta))，
        // 两根取 q/a 和 c/q，避免 b 与 sqrt(delta) 接近时发生灾难性相消。
        double q = -0.5 * (b + copysign(sqrtRoot, b));
        double x1 = q / a;
        double x2 = c / q;
        // 保持与原公式一致的输出顺序：a>0 时 x1 为较大根，a<0 时 x1 为较小根。
        if ((a > 0 && x1 < x2) || (a < 0 && x1 > x2)) {
            double tmp = x1;
            x1 = x2;
            x2 = tmp;
        }
        cout << "一元二次方程的解x1=" << x1 << ", x2=" << x2 << endl;
    } else if (delta == 0) {
        double x = -b / den;
        cout << "一元二次方程有两个相同的解x1=x2=" << x << endl;
    } else {
        cout << "一元二次方程有两个虚根" << endl;
        double sqrtRoot = sqrt(-delta); // 计算一次平方根以减少计算量
        double realPart = -b / den;
        double imagPart = fabs(sqrtRoot / den); // 虚部取正，避免出现 "+-1.0000i"
        cout << "x1=" << realPart << "+" << imagPart << "i, "
             << "x2=" << realPart << "-" << imagPart << "i" << endl;
    }
    cout.flags(oldFlags);
    cout.precision(oldPrecision);
}
