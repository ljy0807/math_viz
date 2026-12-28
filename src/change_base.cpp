// change_base.cpp：任意进制转换；全部数值逻辑在纯函数中完成。
#include "change_base.h"

#include <cctype>
#include <climits>
#include <iostream>
#include <limits>

using namespace std;

void displayErrorMessage(const string& msg) {
    cout << "错误: " << msg << endl;
}

static int digit_value(char c) {
    unsigned char u = static_cast<unsigned char>(c);
    if (u >= '0' && u <= '9') return u - '0';
    if (u >= 'a' && u <= 'z') return u - 'a' + 10;
    if (u >= 'A' && u <= 'Z') return u - 'A' + 10;
    return -1;
}

const char* radix_status_message(int status) {
    switch (status) {
    case RADIX_OK: return "转换成功";
    case RADIX_INVALID_BASE: return "进制必须在2到36之间!";
    case RADIX_INVALID_CASE: return "输出类型必须为1或2!";
    case RADIX_EMPTY: return "输入的数字不能为空!";
    case RADIX_OVERFLOW: return "输入的数字太大，无法转换！";
    case RADIX_INVALID_NUMBER: return "输入包含不支持的字符或数字超出当前进制！";
    default: return "进制转换失败";
    }
}

int convert_radix(const string& number, int inBase, int outBase, int letterCase, string& result) {
    result.clear();
    if (inBase < MIN_BASE || inBase > MAX_BASE || outBase < MIN_BASE || outBase > MAX_BASE) {
        return RADIX_INVALID_BASE;
    }
    if (letterCase != 1 && letterCase != 2) {
        return RADIX_INVALID_CASE;
    }
    if (number.empty()) {
        return RADIX_EMPTY;
    }
    bool negative = number[0] == '-';
    size_t start = negative ? 1 : 0;
    if (start >= number.size()) {
        return RADIX_INVALID_NUMBER;
    }
    // 以无符号幅值解析，使负数的 LLONG_MIN 幅值 2^63 也可表示。
    const unsigned long long positiveLimit = static_cast<unsigned long long>(LLONG_MAX);
    const unsigned long long negativeLimit = positiveLimit + 1ULL;
    const unsigned long long limit = negative ? negativeLimit : positiveLimit;
    unsigned long long magnitude = 0;
    for (size_t i = start; i < number.size(); ++i) {
        int digit = digit_value(number[i]);
        if (digit < 0 || digit >= inBase) {
            return RADIX_INVALID_NUMBER;
        }
        if (magnitude > (limit - static_cast<unsigned long long>(digit)) / static_cast<unsigned long long>(inBase)) {
            return RADIX_OVERFLOW;
        }
        magnitude = magnitude * static_cast<unsigned long long>(inBase) + static_cast<unsigned long long>(digit);
    }
    if (magnitude == 0) {
        negative = false;
    }
    if (magnitude == 0) {
        result = "0";
    } else {
        unsigned long long remaining = magnitude;
        while (remaining > 0) {
            int remainder = static_cast<int>(remaining % static_cast<unsigned long long>(outBase));
            char symbol = remainder < 10
                ? static_cast<char>('0' + remainder)
                : static_cast<char>((letterCase == 1 ? 'A' : 'a') + remainder - 10);
            result.insert(result.begin(), symbol);
            remaining /= static_cast<unsigned long long>(outBase);
        }
    }
    if (negative) {
        result.insert(result.begin(), '-');
    }
    return RADIX_OK;
}

radix_trace_result convert_radix_traced(const string& number, int inBase, int outBase, int letterCase) {
    radix_trace_result trace;
    trace.input = number;
    trace.inBase = inBase;
    trace.outBase = outBase;
    trace.letterCase = letterCase;
    trace.status = convert_radix(number, inBase, outBase, letterCase, trace.value);
    if (trace.status != RADIX_OK) {
        return trace;
    }
    bool negative = number[0] == '-';
    size_t start = negative ? 1 : 0;
    unsigned long long magnitude = 0;
    const size_t totalDigits = number.size() - start;
    for (size_t i = start; i < number.size(); ++i) {
        int digit = digit_value(number[i]);
        magnitude = magnitude * static_cast<unsigned long long>(inBase) + static_cast<unsigned long long>(digit);
        radix_decode_step ds;
        ds.digit = number[i];
        ds.digitValue = digit;
        ds.power = static_cast<int>(totalDigits - 1 - (i - start));
        ds.runningDec = to_string(magnitude);
        trace.decodeSteps.push_back(ds);
    }
    trace.negative = negative && magnitude != 0;
    trace.decimalValue = (trace.negative ? "-" : "") + to_string(magnitude);
    if (magnitude == 0) {
        radix_encode_step es;
        es.dividend = "0";
        es.base = outBase;
        es.quotient = "0";
        es.remainder = 0;
        es.digit = '0';
        trace.encodeSteps.push_back(es);
    } else {
        unsigned long long remaining = magnitude;
        while (remaining > 0) {
            unsigned long long next = remaining / static_cast<unsigned long long>(outBase);
            int remainder = static_cast<int>(remaining % static_cast<unsigned long long>(outBase));
            char symbol = remainder < 10
                ? static_cast<char>('0' + remainder)
                : static_cast<char>((letterCase == 1 ? 'A' : 'a') + remainder - 10);
            radix_encode_step es;
            es.dividend = to_string(remaining);
            es.base = outBase;
            es.quotient = to_string(next);
            es.remainder = remainder;
            es.digit = symbol;
            trace.encodeSteps.push_back(es);
            remaining = next;
        }
    }
    return trace;
}

void changeBase() {
    cout << "进制转换" << endl;
    string number;
    cout << "请输入要转换的数字：";
    if (!(cin >> number)) {
        return;
    }
    int inBase = 0, outBase = 0, outType = 0;
    cout << "请输入输入数字的进制(2到36之间):";
    if (!(cin >> inBase)) {
        if (cin.eof()) return;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        displayErrorMessage(radix_status_message(RADIX_INVALID_BASE));
        return;
    }
    cout << "请输入输出数字的进制(2到36之间):";
    if (!(cin >> outBase)) {
        if (cin.eof()) return;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        displayErrorMessage(radix_status_message(RADIX_INVALID_BASE));
        return;
    }
    cout << "输出为大写/小写字母？(1/2):";
    if (!(cin >> outType)) {
        if (cin.eof()) return;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        displayErrorMessage(radix_status_message(RADIX_INVALID_CASE));
        return;
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    string converted;
    int status = convert_radix(number, inBase, outBase, outType, converted);
    if (status != RADIX_OK) {
        displayErrorMessage(radix_status_message(status));
        return;
    }
    cout << "转换结果：" << converted << endl;
}
