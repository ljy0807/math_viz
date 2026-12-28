// head.cpp：主菜单标题与各类提示的输出实现
#include "head.h"

using namespace std;
void head()
{
    cout << "//---***********//math_viz · 数学谐振实验室//---***********//" << endl;
    cout << "1. 简介" << endl;
    cout << "2. 计算e" << endl;
    cout << "3. 计算π" << endl;
    cout << "4. 矩阵运算" << endl;
    cout << "5. 定积分运算" << endl;
    cout << "6. 函数求导" << endl;
    cout << "7. 线性方程组求解" << endl;
    cout << "8. 函数零点求解" << endl;
    cout << "9. 函数极值求解" << endl;
    cout << "10. 一元二次方程求根" << endl;
    cout << "11. 进制转换" << endl;
    cout << "12. 高精度计算" << endl;
    cout << "0. 退出" << endl;
}
void wa()
{
    cerr << "您的选择有误，请重新输入！" << endl;
}
void ch(){
    cout << "请输入您的选择：";
}
