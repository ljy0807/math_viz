// e.cpp：用阶乘级数计算 e 的实现
#include "e.h"

using namespace std;

void calculate_e() {
    try {
        cout << "计算e的值，请输入一个正整数（小于等于20）：" << endl;
        int n = 0;

        // 输入验证
        while (!(cin >> n) || n <= 0 || n > 20) {
            cin.clear(); // 清除错误标志位
            cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略错误输入
            if (n <= 0) {
                throw invalid_argument("输入无效，请输入一个正整数: ");
            } else if (n > 20) {
                throw out_of_range("输入过大，无法保证计算精度，请输入一个小于等于20的整数。");
            }
        }

        double e = 1.0;
        double term = 1.0; // 1/i!

        // 优化计算方法，避免重复计算阶乘
        for (int i = 1; i <= n; ++i) {
            term /= i; // 通过上一项除以i得到下一项
            e += term; // 加上1/i!这一项
        }

        cout << "e ≈ " << e << endl;
    } catch (const invalid_argument& e) {
        cout << e.what() << endl;
    } catch (const out_of_range& e) {
        cout << e.what() << endl;
    } catch (const exception& e) {
        cout << "发生未知错误: " << e.what() << endl;
    }

    // 避免无限递归，当输入无效时，让用户重新输入
    if (cin.fail()) {
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        cout << "请重新尝试输入。" << endl;
        calculate_e();
    }
}
