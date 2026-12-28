// pi.cpp：计算 π 的两种方法实现
#define _USE_MATH_DEFINES
#include "pi.h"
using namespace std;

void pi_head()
{
    cout << "计算π" << endl;
    cout << "1. 用Leibniz公式计算π" << endl;
    cout << "2. 用割圆术计算π" << endl;
    cout << "3. 退出" << endl;
    cout << "请输入您的选择：";
}

// 输入验证逻辑提取到一个单独的函数
int getValidInput(int min, int max, const string& prompt)
{
    int input;
    while (true)
    {
        cout << prompt;
        if (!(cin >> input) || input < min || input > max)
        {
            if (cin.eof())
            {
                return -1; // 输入已结束
            }
            cout << "输入无效，请输入一个" << min << "到" << max << "之间的整数。" << endl;
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
        }
        else
        {
            return input;
        }
    }
}

// 使用莱布尼茨公式计算 pi 的近似值
void calculatePiLeibniz()
{
    int terms = getValidInput(1, 100000000, "请输入要计算 pi 的项数: "); // 建议减少默认的最大项数，避免计算时间过长
    if (terms < 0)
    {
        return;
    }
    double pi_value = 0.0;
    for (int i = 0; i < terms; i++)
    {
        double denominator = 2 * i + 1;
        pi_value += (i % 2 == 0 ? 1.0 : -1.0) / denominator;
    }
    pi_value *= 4;
    cout << "莱布尼茨公式计算得到的 pi 的近似值为: " << pi_value << endl;
}

// 使用割圆术计算 pi 的近似值
void calculatePiCircumference()
{
    int terms = getValidInput(3, 1000000, "请输入要计算 pi 的内接多边形的边数: "); // 建议减少默认的最大边数，避免计算结果不稳定
    if (terms < 0)
    {
        return;
    }
    double angle = M_PI / terms;
    double sin_value = sin(angle / 2);
    double pi_value = terms * 2 * sin_value; // 使用正确的公式计算
    cout << "割圆术计算得到的 pi 的近似值为: " << pi_value << endl;
}
