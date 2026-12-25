// high_pre_com.cpp：高精度整数的四则运算和表达式求值实现
// 原先写在 high_pre_com.h 中的 big_int 类已改为“纯数据结构 + 普通函数”。
#include "high_pre_com.h"

#include <algorithm>
#include <cctype>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stack>
#include <stdexcept>
#include <string>
#include <vector>

using namespace std;

// 返回规范化的零：digits 为 {0}，符号为非负。
static big_int makeZero()
{
    return big_int{};
}

// 比较两个非负整数的绝对值，返回 -1、0 或 1。
static int compareMagnitude(const vector<int>& left, const vector<int>& right)
{
    if (left.size() != right.size()) {
        return left.size() > right.size() ? 1 : -1;
    }
    for (size_t i = left.size(); i-- > 0;) {
        if (left[i] != right[i]) {
            return left[i] > right[i] ? 1 : -1;
        }
    }
    return 0;
}

// 把两个非负的绝对值按位相加，返回低位在前的十进制位。
static vector<int> addMagnitude(const vector<int>& left, const vector<int>& right)
{
    vector<int> digits;
    int carry = 0;
    size_t length = max(left.size(), right.size());
    for (size_t i = 0; i < length || carry != 0; ++i) {
        int sum = carry;
        if (i < left.size()) {
            sum += left[i];
        }
        if (i < right.size()) {
            sum += right[i];
        }
        digits.push_back(sum % 10);
        carry = sum / 10;
    }
    if (digits.empty()) {
        digits.push_back(0);
    }
    return digits;
}

// 计算非负绝对值 left - right，调用前必须保证 left >= right。
static vector<int> subtractMagnitude(const vector<int>& left, const vector<int>& right)
{
    vector<int> digits(left.size(), 0);
    int borrow = 0;
    for (size_t i = 0; i < left.size(); ++i) {
        int difference = left[i] - borrow;
        if (i < right.size()) {
            difference -= right[i];
        }
        if (difference < 0) {
            difference += 10;
            borrow = 1;
        } else {
            borrow = 0;
        }
        digits[i] = difference;
    }
    return digits;
}

big_int big_int_from_int(int value)
{
    big_int result;
    result.negative = value < 0;
    // 先转成 long long，避免对 INT_MIN 直接取绝对值时溢出。
    long long number = value;
    if (number < 0) {
        number = -number;
    }
    if (number == 0) {
        return result;
    }
    result.digits.clear();
    while (number > 0) {
        result.digits.push_back(static_cast<int>(number % 10));
        number /= 10;
    }
    return result;
}

void big_int_normalize(big_int& value)
{
    while (value.digits.size() > 1 && value.digits.back() == 0) {
        value.digits.pop_back();
    }
    if (value.digits.empty()) {
        value.digits.push_back(0);
    }
    if (value.digits.size() == 1 && value.digits[0] == 0) {
        value.negative = false;
    }
}

bool big_int_is_zero(const big_int& value)
{
    return value.digits.size() == 1 && value.digits[0] == 0;
}

int big_int_compare(const big_int& left, const big_int& right)
{
    if (left.negative != right.negative) {
        return left.negative ? -1 : 1;
    }
    int result = compareMagnitude(left.digits, right.digits);
    return left.negative ? -result : result;
}

big_int big_int_neg(const big_int& value)
{
    big_int result = value;
    if (!big_int_is_zero(result)) {
        result.negative = !result.negative;
    }
    return result;
}

big_int big_int_add(const big_int& left, const big_int& right)
{
    big_int result;
    if (left.negative == right.negative) {
        // 同号相加：绝对值相加，符号不变。
        result.digits = addMagnitude(left.digits, right.digits);
        result.negative = left.negative;
    } else {
        // 异号相加：用较大的绝对值减去较小的绝对值，符号取绝对值较大者。
        int comparison = compareMagnitude(left.digits, right.digits);
        if (comparison == 0) {
            return makeZero();
        }
        if (comparison > 0) {
            result.digits = subtractMagnitude(left.digits, right.digits);
            result.negative = left.negative;
        } else {
            result.digits = subtractMagnitude(right.digits, left.digits);
            result.negative = right.negative;
        }
    }
    big_int_normalize(result);
    return result;
}

big_int big_int_sub(const big_int& left, const big_int& right)
{
    // 减去一个数等于加上它的相反数。
    return big_int_add(left, big_int_neg(right));
}

big_int big_int_mul(const big_int& left, const big_int& right)
{
    if (big_int_is_zero(left) || big_int_is_zero(right)) {
        return makeZero();
    }

    big_int result;
    result.digits.assign(left.digits.size() + right.digits.size(), 0);
    for (size_t i = 0; i < left.digits.size(); ++i) {
        int carry = 0;
        for (size_t j = 0; j < right.digits.size(); ++j) {
            int sum = result.digits[i + j] + left.digits[i] * right.digits[j] + carry;
            result.digits[i + j] = sum % 10;
            carry = sum / 10;
        }
        // 内层循环结束后，carry 加到当前乘积的下一位。
        size_t position = i + right.digits.size();
        while (carry > 0) {
            int sum = result.digits[position] + carry;
            result.digits[position] = sum % 10;
            carry = sum / 10;
            ++position;
        }
    }
    result.negative = (left.negative != right.negative);
    big_int_normalize(result);
    return result;
}

big_int big_int_div(const big_int& left, const big_int& right)
{
    if (big_int_is_zero(right)) {
        throw invalid_argument("除以零错误");
    }
    if (big_int_is_zero(left)) {
        return makeZero();
    }

    // 先取绝对值，用小学竖式逐位试商，最后再决定商的符号。
    big_int dividend = left;
    big_int divisor = right;
    dividend.negative = false;
    divisor.negative = false;

    big_int remainder;  // 余数始终为非负数
    big_int quotient;   // 初始为 0，每处理一位就在末尾追加一位商
    for (size_t i = dividend.digits.size(); i-- > 0;) {
        // 把被除数的下一位落下来：新余数 = 旧余数 * 10 + 当前位。
        remainder.digits.insert(remainder.digits.begin(), dividend.digits[i]);
        big_int_normalize(remainder);

        int digit = 0;
        while (compareMagnitude(remainder.digits, divisor.digits) >= 0) {
            remainder.digits = subtractMagnitude(remainder.digits, divisor.digits);
            big_int_normalize(remainder);
            ++digit;
        }
        quotient.digits.push_back(digit);
    }

    reverse(quotient.digits.begin(), quotient.digits.end());
    quotient.negative = (left.negative != right.negative);
    big_int_normalize(quotient);
    return quotient;
}

bool big_int_read(istream& input, big_int& value)
{
    string text;
    if (!(input >> text) || text.empty()) {
        return false;
    }

    bool negative = false;
    size_t start = 0;
    if (text[0] == '-') {
        if (text.size() == 1) {
            return false;
        }
        negative = true;
        start = 1;
    }

    for (size_t i = start; i < text.size(); ++i) {
        if (!isdigit(static_cast<unsigned char>(text[i]))) {
            return false;
        }
    }

    big_int parsed;
    parsed.digits.clear();
    for (size_t i = text.size(); i-- > start;) {
        parsed.digits.push_back(text[i] - '0');
    }
    parsed.negative = negative;
    big_int_normalize(parsed);
    value = parsed;
    return true;
}

void big_int_print(ostream& output, const big_int& value)
{
    if (value.negative) {
        output << '-';
    }
    for (size_t i = value.digits.size(); i-- > 0;) {
        output << value.digits[i];
    }
}

big_int applyOp(const big_int& left, const big_int& right, char op)
{
    switch (op) {
    case '+':
        return big_int_add(left, right);
    case '-':
        return big_int_sub(left, right);
    case '*':
        return big_int_mul(left, right);
    case '/':
        if (big_int_is_zero(right)) {
            throw runtime_error("除以零错误");
        }
        return big_int_div(left, right);
    default:
        throw invalid_argument("无效运算符");
    }
}

void evaluateExpression()
{
    // 运算符优先级表，数字越大优先级越高；括号在入栈时单独处理。
    static const map<char, int> opPrecedence = {
        {'+', 1}, {'-', 1},
        {'*', 2}, {'/', 2},
        {'(', 0}, {')', 0},
        {'[', 0}, {']', 0},
        {'{', 0}, {'}', 0}
    };

    // 菜单用 cin >> choice 读入选项，这里丢弃该行剩余的换行符。
    cin.ignore(numeric_limits<streamsize>::max(), '\n');

    bool validExpression = false;
    string expression;
    while (!validExpression) {
        try {
            stack<big_int> values;
            stack<char> ops;
            stack<char> brackets;

            cout << "请输入表达式： ";
            if (!getline(cin, expression)) {
                return;  // 输入已结束，返回主菜单，避免在文件末尾死循环
            }
            istringstream iss(expression);
            string token;

            while (iss >> token) {
                for (size_t i = 0; i < token.size(); ++i) {
                    char c = token[i];

                    // 处理数字（支持括号后的负号，如 (-5)）。
                    if (isdigit(static_cast<unsigned char>(c)) ||
                        (c == '-' && (i == 0 || token[i - 1] == '(' || token[i - 1] == '[' || token[i - 1] == '{'))) {
                        size_t start = i;
                        while (i < token.size() && (isdigit(static_cast<unsigned char>(token[i])) || (i == start && token[i] == '-'))) {
                            ++i;
                        }
                        istringstream numStream(token.substr(start, i - start));
                        big_int number;
                        if (!big_int_read(numStream, number)) {
                            throw invalid_argument("数字格式错误");
                        }
                        values.push(number);
                        --i;
                    }
                    // 处理左括号。
                    else if (c == '(' || c == '[' || c == '{') {
                        ops.push(c);
                        brackets.push(c);
                    }
                    // 处理右括号并计算到与之匹配的左括号为止。
                    else if (c == ')' || c == ']' || c == '}') {
                        char expected = (c == ')') ? '(' : (c == ']') ? '[' : '{';
                        if (brackets.empty() || brackets.top() != expected) {
                            throw invalid_argument("括号不匹配");
                        }
                        brackets.pop();

                        while (!ops.empty() && ops.top() != expected) {
                            char op = ops.top();
                            ops.pop();
                            big_int val2 = values.top();
                            values.pop();
                            big_int val1 = values.top();
                            values.pop();
                            values.push(applyOp(val1, val2, op));
                        }
                        ops.pop();  // 弹出左括号
                    }
                    // 处理四则运算符：先算完栈中优先级不低于它的运算。
                    else if (opPrecedence.count(c) != 0) {
                        while (!ops.empty() && opPrecedence.at(ops.top()) >= opPrecedence.at(c)) {
                            char op = ops.top();
                            ops.pop();
                            big_int val2 = values.top();
                            values.pop();
                            big_int val1 = values.top();
                            values.pop();
                            values.push(applyOp(val1, val2, op));
                        }
                        ops.push(c);
                    } else {
                        throw invalid_argument("无效字符: " + string(1, c));
                    }
                }
            }

            if (!brackets.empty()) {
                throw invalid_argument("缺少闭合括号");
            }

            // 处理栈中剩余运算。
            while (!ops.empty()) {
                char op = ops.top();
                ops.pop();
                big_int val2 = values.top();
                values.pop();
                big_int val1 = values.top();
                values.pop();
                values.push(applyOp(val1, val2, op));
            }

            if (values.size() != 1) {
                throw invalid_argument("表达式格式错误");
            }

            big_int result = values.top();
            cout << "计算结果： ";
            big_int_print(cout, result);
            cout << endl;
            validExpression = true;
        } catch (const exception& e) {
            cerr << "错误: " << e.what() << endl;
            validExpression = false;  // 允许重新输入表达式
        }
    }
}
