// change_base.cpp：任意进制转换的实现
#include "change_base.h"

using namespace std;

void displayErrorMessage(const string& msg) {
    cout << "错误: " << msg << endl;
}

void changeBase() {
    cout << "进制转换" << endl;
    string num;
    cout << "请输入要转换的数字：";
    if (!(cin >> num)) {
        return; // 输入结束
    }
    if (num.empty()) {
        displayErrorMessage("输入的数字不能为空!");
        return;
    }

    int inBase = 0, outBase = 0;
    cout << "请输入输入数字的进制(2到36之间):";
    if (!(cin >> inBase)) {
        if (cin.eof()) {
            return;
        }
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        displayErrorMessage("输入无效，必须是整数且在指定范围内!");
        return;
    }
    cout << "请输入输出数字的进制(2到36之间):";
    if (!(cin >> outBase)) {
        if (cin.eof()) {
            return;
        }
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        displayErrorMessage("输入无效，必须是整数且在指定范围内!");
        return;
    }

    if (inBase < MIN_BASE || inBase > MAX_BASE || outBase < MIN_BASE || outBase > MAX_BASE) {
        displayErrorMessage("进制必须在2到36之间!");
        return;
    }

    int outType = 0;
    cout << "输出为大写/小写字母？(1/2):";
    if (!(cin >> outType)) {
        if (cin.eof()) {
            return;
        }
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        displayErrorMessage("输入无效，必须是整数且在指定范围内!");
        return;
    }

    if (outType != 1 && outType != 2) {
        displayErrorMessage("输出类型必须为1或2!");
        return;
    }

    bool isNeg = false;
    int sIdx = 0;
    if (num[0] == '-') {
        isNeg = true;
        sIdx = 1;
    }

    long long decNum = 0;
    bool isValid = true;

    for (int i = sIdx; i < num.length(); i++) {
        int d;
        if (isdigit(num[i])) {
            d = num[i] - '0';
        } else if (isalpha(num[i])) {
            if (islower(num[i])) {
                d = num[i] - 'a' + 10;
            } else if (isupper(num[i])) {
                d = num[i] - 'A' + 10;
            } else {
                isValid = false;
                displayErrorMessage("不支持的字符！");
                break;
            }
        } else {
            isValid = false;
            displayErrorMessage("不支持的字符！");
            break;
        }

        if (d >= inBase) {
            isValid = false;
            displayErrorMessage("数字中的字符不支持当前进制！");
            break;
        }

        if (decNum > (LLONG_MAX - d) / inBase) {
            isValid = false;
            displayErrorMessage("输入的数字太大，无法转换！");
            break;
        }

        decNum = decNum * inBase + d;
    }

    if (!isValid) {
        return;
    }

    if (decNum == 0) {
        decNum = 0;
        isNeg = false;
    }

    string res = "";
    if (decNum == 0) {
        res = "0";
    } else {
        long long absDecNum = abs(decNum);
        while (absDecNum > 0) {
            int r = absDecNum % outBase;
            if (r < 10) {
                res = char('0' + r) + res;
            } else {
                char c = outType == 1 ? 'A' + r - 10 : 'a' + r - 10;
                res = c + res;
            }
            absDecNum /= outBase;
        }
    }

    if (isNeg) {
        res = "-" + res;
    }

    cout << "转换结果：" << res << endl;
}
