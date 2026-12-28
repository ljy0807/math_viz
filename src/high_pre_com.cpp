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

namespace {

// 递归下降表达式解析器：先做词法和语法检查，再在检查过的位置上求值，
// 因此不会出现操作数不足却弹栈的情况。
struct expr_parser {
    const string& text;
    size_t pos;

    explicit expr_parser(const string& source) : text(source), pos(0) {}

    void skipSpaces()
    {
        while (pos < text.size() && isspace(static_cast<unsigned char>(text[pos]))) {
            ++pos;
        }
    }

    char peek()
    {
        skipSpaces();
        return pos < text.size() ? text[pos] : '\0';
    }

    bool atEnd()
    {
        return peek() == '\0';
    }

    // expression := term (('+' | '-') term)*
    big_int parseExpression()
    {
        big_int value = parseTerm();
        while (true) {
            char op = peek();
            if (op != '+' && op != '-') {
                return value;
            }
            ++pos;
            big_int right = parseTerm();
            value = applyOp(value, right, op);
        }
    }

    // term := factor (('*' | '/') factor)*
    big_int parseTerm()
    {
        big_int value = parseFactor();
        while (true) {
            char op = peek();
            if (op != '*' && op != '/') {
                return value;
            }
            ++pos;
            big_int right = parseFactor();
            value = applyOp(value, right, op);
        }
    }

    // factor := ('+' | '-') factor | primary
    big_int parseFactor()
    {
        char c = peek();
        if (c == '+') {
            ++pos;
            return parseFactor();
        }
        if (c == '-') {
            ++pos;
            return big_int_neg(parseFactor());
        }
        return parsePrimary();
    }

    // primary := 非负整数 | '(' expression ')' 等三种括号
    big_int parsePrimary()
    {
        char c = peek();
        if (c == '(' || c == '[' || c == '{') {
            ++pos;
            char expected = (c == '(') ? ')' : (c == '[') ? ']' : '}';
            big_int value = parseExpression();
            if (peek() != expected) {
                throw invalid_argument("括号不匹配");
            }
            ++pos;
            return value;
        }
        if (c == ')' || c == ']' || c == '}') {
            throw invalid_argument("括号不匹配");
        }
        if (!isdigit(static_cast<unsigned char>(c))) {
            if (c == '\0') {
                throw invalid_argument("表达式不完整");
            }
            throw invalid_argument("表达式格式错误");
        }

        string digits;
        while (pos < text.size() && isdigit(static_cast<unsigned char>(text[pos]))) {
            digits.push_back(text[pos]);
            ++pos;
        }
        istringstream numberStream(digits);
        big_int value;
        if (!big_int_read(numberStream, value)) {
            throw invalid_argument("数字格式错误");
        }
        return value;
    }
};

}  // namespace

void evaluateExpression()
{
    // 菜单用 cin >> choice 读入选项，这里丢弃该行剩余的换行符。
    cin.ignore(numeric_limits<streamsize>::max(), '\n');

    while (true) {
        cout << "请输入表达式： ";
        string expression;
        if (!getline(cin, expression)) {
            return;  // 输入已结束，返回主菜单，避免在文件末尾死循环
        }
        try {
            expr_parser parser(expression);
            big_int result = parser.parseExpression();
            if (!parser.atEnd()) {
                throw invalid_argument("表达式格式错误");
            }
            cout << "计算结果： ";
            big_int_print(cout, result);
            cout << endl;
            return;
        } catch (const exception& e) {
            cerr << "错误: " << e.what() << endl;
        }
    }
}
