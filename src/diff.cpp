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
        cout << "输入无效，请输入一个数字: ";
        cin.clear(); 
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    cout << "请输入步长h(步长越小,误差越小,但计算时间越长,建议h的取值在1e-6到1e-3之间): ";
    while (!(cin >> h) || h <= 0) {
        cout << "输入无效，请输入一个大于零的数字: ";
        cin.clear();  
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); 
    }
    cout << "求导结果为: " << (func(x+h) - func(x-h)) / (2*h) << endl;
}
