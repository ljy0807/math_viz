// pi.cpp：两种 π 近似算法；核心计算为纯函数，CLI 只处理输入输出。
#include "pi.h"
#include "e.h"

#include <cmath>
#include <iostream>
#include <limits>
#include <vector>

using namespace std;

static constexpr int MAX_LEIBNIZ_TERMS = 100000000;
static constexpr int MAX_INSCRIBED_SIDES = 1000000;

double exact_pi_value() {
    return acos(-1.0);
}

void pi_head() {
    cout << "计算π" << endl;
    cout << "1. 用Leibniz公式计算π" << endl;
    cout << "2. 用割圆术计算π" << endl;
    cout << "3. 退出" << endl;
    cout << "请输入您的选择：";
}

double leibniz_pi_value(int terms) {
    if (terms < 1 || terms > MAX_LEIBNIZ_TERMS) {
        return numeric_limits<double>::quiet_NaN();
    }
    double sum = 0.0;
    double compensation = 0.0;
    for (int i = 0; i < terms; ++i) {
        double denominator = 2.0 * static_cast<double>(i) + 1.0;
        double term = (i % 2 == 0 ? 1.0 : -1.0) / denominator;
        double y = term - compensation;
        double t = sum + y;
        compensation = (t - sum) - y;
        sum = t;
    }
    return sum * 4.0;
}

double inscribed_pi_value(int sides) {
    if (sides < 3 || sides > MAX_INSCRIBED_SIDES) {
        return numeric_limits<double>::quiet_NaN();
    }
    // 独立于编译器扩展宏的 π 常量，供内接正多边形半角公式使用。
    const double pi = exact_pi_value();
    // 内接正 n 边形每边所对的半圆心角为 π/(2n)，周长 2n·sin(π/(2n)) 逼近单位圆半周长 π。
    const double halfAngle = pi / (2.0 * static_cast<double>(sides));
    return static_cast<double>(sides) * 2.0 * sin(halfAngle);
}

vector<pi_frame> pi_inscribed_batch(int maxSides) {
    vector<pi_frame> frames;
    if (maxSides < 3 || maxSides > MAX_INSCRIBED_SIDES) {
        return frames;
    }
    static const int schedule[] = {
        3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 96, 128, 160, 192,
        256, 384, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1000000
    };
    const long double refPi = acosl(-1.0L);
    vector<int> targets;
    for (int s : schedule) {
        if (s <= maxSides) targets.push_back(s);
    }
    if (targets.empty() || targets.back() != maxSides) {
        targets.push_back(maxSides);
    }
    frames.reserve(targets.size());
    for (int n : targets) {
        double value = inscribed_pi_value(n);
        pi_frame frame;
        frame.n = n;
        frame.value = value;
        frame.absError = static_cast<double>(fabsl(static_cast<long double>(value) - refPi));
        frames.push_back(frame);
    }
    return frames;
}

vector<pi_frame> pi_leibniz_batch(int maxTerms) {
    vector<pi_frame> frames;
    if (maxTerms < 1 || maxTerms > MAX_LEIBNIZ_TERMS) {
        return frames;
    }
    static const int schedule[] = {
        1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 200,
        256, 320, 400, 512, 640, 800, 1000, 1280, 1600, 2000, 2500, 3200, 4000, 5000,
        6400, 8000, 10000, 12800, 16000, 20000, 25600, 32000, 40000, 50000, 64000,
        80000, 100000, 200000, 500000, 1000000, 2000000, 5000000, 10000000
    };
    vector<int> targets;
    for (int t : schedule) {
        if (t <= maxTerms) targets.push_back(t);
    }
    if (targets.empty() || targets.back() != maxTerms) {
        targets.push_back(maxTerms);
    }
    const long double refPi = acosl(-1.0L);
    frames.reserve(targets.size());
    double sum = 0.0;
    double compensation = 0.0;
    size_t cursor = 0;
    // 单趟 O(N) 累加并在里程碑采样，消除旧版 48 帧各自从 0 重算的浪费。
    for (int i = 0; i < maxTerms; ++i) {
        double denominator = 2.0 * static_cast<double>(i) + 1.0;
        double term = (i % 2 == 0 ? 1.0 : -1.0) / denominator;
        double y = term - compensation;
        double t = sum + y;
        compensation = (t - sum) - y;
        sum = t;
        int count = i + 1;
        while (cursor < targets.size() && count == targets[cursor]) {
            double approx = sum * 4.0;
            pi_frame frame;
            frame.n = count;
            frame.value = approx;
            frame.absError = static_cast<double>(fabsl(static_cast<long double>(approx) - refPi));
            frames.push_back(frame);
            ++cursor;
        }
    }
    return frames;
}

bool read_bounded_integer(int minValue, int maxValue, const string& prompt, int& value) {
    while (true) {
        cout << prompt;
        string token;
        if (!(cin >> token)) {
            return false;
        }
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        int parsed = 0;
        if (parse_positive_integer(token, parsed) && parsed >= minValue && parsed <= maxValue) {
            value = parsed;
            return true;
        }
        cout << "输入无效，请输入一个" << minValue << "到" << maxValue << "之间的整数。" << endl;
    }
}

int getValidInput(int min, int max, const string& prompt) {
    int value = 0;
    return read_bounded_integer(min, max, prompt, value) ? value : -1;
}

void calculatePiLeibniz() {
    int terms = 0;
    if (!read_bounded_integer(1, 100000000, "请输入要计算 pi 的项数: ", terms)) {
        return;
    }
    cout << "莱布尼茨公式计算得到的 pi 的近似值为: " << leibniz_pi_value(terms) << endl;
}

void calculatePiCircumference() {
    int sides = 0;
    if (!read_bounded_integer(3, 1000000, "请输入要计算 pi 的内接多边形的边数: ", sides)) {
        return;
    }
    cout << "割圆术计算得到的 pi 的近似值为: " << inscribed_pi_value(sides) << endl;
}
