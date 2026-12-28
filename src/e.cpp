// e.cpp：用阶乘级数计算 e 的实现。
#include "e.h"

#include <cmath>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

using namespace std;

bool parse_positive_integer(const string& text, int& value) {
    if (text.empty() || text.size() > 9) {
        return false;
    }
    int parsed = 0;
    for (size_t i = 0; i < text.size(); ++i) {
        if (text[i] < '0' || text[i] > '9') {
            return false;
        }
        parsed = parsed * 10 + (text[i] - '0');
    }
    if (parsed <= 0) {
        return false;
    }
    value = parsed;
    return true;
}

bool e_series_at(int n, e_series_frame& frame) {
    if (n < 1 || n > MAX_E_ORDER) {
        return false;
    }
    const long double refE = expl(1.0L);
    double value = 1.0;
    double term = 1.0;
    for (int i = 1; i <= n; ++i) {
        term /= static_cast<double>(i);
        value += term;
    }
    frame.n = n;
    frame.term = term;
    frame.value = value;
    frame.absError = static_cast<double>(fabsl(static_cast<long double>(value) - refE));
    return true;
}

vector<e_series_frame> e_series_batch(int maxN) {
    vector<e_series_frame> frames;
    if (maxN < 1 || maxN > MAX_E_ORDER) {
        return frames;
    }
    const long double refE = expl(1.0L);
    frames.reserve(static_cast<size_t>(maxN));
    double value = 1.0;
    double term = 1.0;
    for (int i = 1; i <= maxN; ++i) {
        term /= static_cast<double>(i);
        value += term;
        e_series_frame frame;
        frame.n = i;
        frame.term = term;
        frame.value = value;
        frame.absError = static_cast<double>(fabsl(static_cast<long double>(value) - refE));
        frames.push_back(frame);
    }
    return frames;
}

void calculate_e() {
    cout << "计算e的值，请输入一个正整数（小于等于20）：" << endl;
    while (true) {
        string token;
        if (!(cin >> token)) {
            return;
        }
        // 丢弃该行余下内容，供下一次输入使用。
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        int n = 0;
        if (!parse_positive_integer(token, n) || n > 20) {
            cout << "输入无效，请输入一个1到20之间的正整数: " << endl;
            continue;
        }
        e_series_frame frame;
        e_series_at(n, frame);
        cout << "e ≈ " << frame.value << endl;
        return;
    }
}
