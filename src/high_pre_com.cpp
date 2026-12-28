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

big_int big_int_from_string(const std::string& text)
{
    if (text.empty()) {
        return makeZero();
    }
    size_t start = 0;
    bool negative = false;
    if (text[0] == '-' || text[0] == '+') {
        negative = (text[0] == '-');
        start = 1;
    }
    if (start >= text.size()) {
        return makeZero();
    }
    big_int parsed;
    parsed.digits.clear();
    parsed.digits.reserve(text.size() - start);
    for (size_t i = text.size(); i-- > start;) {
        char c = text[i];
        if (c < '0' || c > '9') {
            return makeZero();
        }
        parsed.digits.push_back(c - '0');
    }
    parsed.negative = negative;
    big_int_normalize(parsed);
    return parsed;
}

std::string big_int_to_string(const big_int& value)
{
    ostringstream output;
    big_int_print(output, value);
    return output.str();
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
    // 多留一位用于最高位的进位，避免末轮传播时越过边界。
    result.digits.assign(left.digits.size() + right.digits.size() + 1, 0);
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

    // 预构建 divisor * 0..9 查表，并用从高位到低位的无前插滑窗 + 二分试商，避免 O(N^2) 头部搬移。
    vector<vector<int>> multiples(10);
    multiples[0] = {0};
    for (int d = 1; d <= 9; ++d) {
        multiples[static_cast<size_t>(d)] = addMagnitude(multiples[static_cast<size_t>(d - 1)], divisor.digits);
        while (multiples[static_cast<size_t>(d)].size() > 1 && multiples[static_cast<size_t>(d)].back() == 0) {
            multiples[static_cast<size_t>(d)].pop_back();
        }
    }

    vector<int> window; // 高位在前，O(1) push_back 落位
    window.reserve(dividend.digits.size());
    big_int quotient;
    quotient.digits.clear();
    quotient.digits.reserve(dividend.digits.size());
    vector<int> remRev;
    remRev.reserve(divisor.digits.size() + 2);

    for (size_t i = dividend.digits.size(); i-- > 0;) {
        window.push_back(dividend.digits[i]);
        // 去掉 window 前导零
        size_t firstNonZero = 0;
        while (firstNonZero + 1 < window.size() && window[firstNonZero] == 0) {
            ++firstNonZero;
        }
        remRev.clear();
        for (size_t k = window.size(); k-- > firstNonZero;) {
            remRev.push_back(window[k]);
        }
        int lo = 0, hi = 9, best = 0;
        while (lo <= hi) {
            int mid = (lo + hi) / 2;
            if (compareMagnitude(remRev, multiples[static_cast<size_t>(mid)]) >= 0) {
                best = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        if (best > 0) {
            vector<int> diff = subtractMagnitude(remRev, multiples[static_cast<size_t>(best)]);
            while (diff.size() > 1 && diff.back() == 0) diff.pop_back();
            window.clear();
            for (size_t k = diff.size(); k-- > 0;) {
                window.push_back(diff[k]);
            }
        } else if (firstNonZero > 0) {
            window.erase(window.begin(), window.begin() + static_cast<ptrdiff_t>(firstNonZero));
        }
        quotient.digits.push_back(best);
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

// 所有解析状态都用普通局部变量显式保存，运算符栈是 vector 而非调用栈。
// 这样超长的一元符号串和超深括号只会被规模上限拒绝，不会触发栈溢出。
bool isOpeningBracket(char op)
{
    return op == '(' || op == '[' || op == '{';
}

char matchingBracket(char op)
{
    return op == '(' ? ')' : (op == '[' ? ']' : '}');
}

bool isBinaryOperator(char op)
{
    return op == '+' || op == '-' || op == '*' || op == '/';
}

int operatorPriority(char op)
{
    if (op == 'n' || op == 'p') {
        return 3;
    }
    if (op == '*' || op == '/') {
        return 2;
    }
    return 1;
}

bool isRightAssociative(char op)
{
    return op == 'n' || op == 'p';
}

bool isAsciiSpace(char c)
{
    return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
}

// 从值栈弹出一个运算符所需的操作数并压回结果。返回 false 时 error 已有说明。
bool applyTopOperator(vector<big_int>& values, vector<char>& operators, string& error,
                      vector<big_int_trace_step>* traceSteps, int& totalSteps)
{
    if (operators.empty()) {
        error = "运算符位置错误";
        return false;
    }
    char op = operators.back();
    operators.pop_back();
    if (op == 'n' || op == 'p') {
        if (values.empty()) {
            error = "表达式不完整";
            return false;
        }
        string operandStr;
        if (traceSteps && traceSteps->size() < MAX_BIG_TRACE_STEPS) {
            operandStr = big_int_to_string(values.back());
        }
        if (op == 'n') {
            values.back() = big_int_neg(values.back());
        }
        ++totalSteps;
        if (traceSteps && traceSteps->size() < MAX_BIG_TRACE_STEPS) {
            big_int_trace_step step;
            step.step = totalSteps;
            step.op = (op == 'n' ? "unary-" : "unary+");
            step.right = std::move(operandStr);
            step.result = big_int_to_string(values.back());
            step.valueStackSize = static_cast<int>(values.size());
            step.opStackSize = static_cast<int>(operators.size());
            traceSteps->push_back(std::move(step));
        }
        return true;
    }
    if (values.size() < 2) {
        error = "表达式不完整";
        return false;
    }
    big_int right = values.back();
    values.pop_back();
    big_int left = values.back();
    values.pop_back();
    big_int computed = applyOp(left, right, op);
    values.push_back(computed);
    ++totalSteps;
    if (traceSteps && traceSteps->size() < MAX_BIG_TRACE_STEPS) {
        big_int_trace_step step;
        step.step = totalSteps;
        step.op = string(1, op);
        step.left = big_int_to_string(left);
        step.right = big_int_to_string(right);
        step.result = big_int_to_string(computed);
        step.valueStackSize = static_cast<int>(values.size());
        step.opStackSize = static_cast<int>(operators.size());
        traceSteps->push_back(std::move(step));
    }
    return true;
}

big_int_evaluation evaluateCore(const string& expression, bool recordTrace)
{
    big_int_evaluation answer;
    if (expression.empty()) {
        answer.error = "表达式不能为空";
        return answer;
    }
    if (expression.size() > MAX_BIG_EXPRESSION_LENGTH) {
        answer.error = "表达式过长，请控制在 4096 个字符以内";
        return answer;
    }

    vector<big_int> values;
    vector<char> operators;
    values.reserve(64);
    operators.reserve(64);
    vector<big_int_trace_step>* tracePtr = recordTrace ? &answer.steps : nullptr;
    bool expectOperand = true;
    size_t position = 0;
    try {
        while (position < expression.size()) {
            char c = expression[position];
            if (isAsciiSpace(c)) {
                ++position;
                continue;
            }
            if (c == '\0' || static_cast<unsigned char>(c) < 0x20) {
                answer.error = "表达式包含不支持的控制字符";
                return answer;
            }
            if (c >= '0' && c <= '9') {
                if (!expectOperand) {
                    answer.error = "数字之间缺少运算符";
                    return answer;
                }
                size_t start = position;
                while (position < expression.size() && expression[position] >= '0' && expression[position] <= '9') {
                    ++position;
                }
                values.push_back(big_int_from_string(expression.substr(start, position - start)));
                expectOperand = false;
                continue;
            }
            if (isOpeningBracket(c)) {
                if (!expectOperand) {
                    answer.error = "括号前缺少运算符";
                    return answer;
                }
                if (operators.size() >= MAX_BIG_OPERATOR_DEPTH) {
                    answer.error = "表达式嵌套过深或运算符过多";
                    return answer;
                }
                operators.push_back(c);
                expectOperand = true;
                ++position;
                continue;
            }
            if (c == ')' || c == ']' || c == '}') {
                if (expectOperand) {
                    answer.error = "括号内表达式不完整";
                    return answer;
                }
                while (!operators.empty() && !isOpeningBracket(operators.back())) {
                    if (!applyTopOperator(values, operators, answer.error, tracePtr, answer.totalSteps)) {
                        return answer;
                    }
                }
                if (operators.empty() || matchingBracket(operators.back()) != c) {
                    answer.error = "括号不匹配";
                    return answer;
                }
                operators.pop_back();
                expectOperand = false;
                ++position;
                continue;
            }
            if (isBinaryOperator(c)) {
                bool unary = expectOperand && (c == '+' || c == '-');
                if (expectOperand && !unary) {
                    answer.error = "运算符位置错误";
                    return answer;
                }
                char incoming = unary ? (c == '+' ? 'p' : 'n') : c;
                while (!operators.empty() && !isOpeningBracket(operators.back())) {
                    char top = operators.back();
                    int topPriority = operatorPriority(top);
                    int incomingPriority = operatorPriority(incoming);
                    if (topPriority < incomingPriority
                        || (topPriority == incomingPriority && isRightAssociative(incoming))) {
                        break;
                    }
                    if (!applyTopOperator(values, operators, answer.error, tracePtr, answer.totalSteps)) {
                        return answer;
                    }
                }
                if (operators.size() >= MAX_BIG_OPERATOR_DEPTH) {
                    answer.error = "表达式嵌套过深或运算符过多";
                    return answer;
                }
                operators.push_back(incoming);
                expectOperand = true;
                ++position;
                continue;
            }
            answer.error = "表达式包含不支持的字符";
            return answer;
        }
        if (expectOperand) {
            answer.error = values.empty() && operators.empty() ? "表达式不能为空" : "表达式不完整";
            return answer;
        }
        while (!operators.empty()) {
            if (isOpeningBracket(operators.back())) {
                answer.error = "括号不匹配";
                return answer;
            }
            if (!applyTopOperator(values, operators, answer.error, tracePtr, answer.totalSteps)) {
                return answer;
            }
        }
        if (values.size() != 1) {
            answer.error = "表达式格式错误";
            return answer;
        }
        answer.status = 0;
        answer.value = values.back();
        return answer;
    } catch (const bad_alloc&) {
        answer.error = "表达式规模过大，内存不足";
        return answer;
    } catch (const exception& error) {
        answer.error = error.what();
        return answer;
    }
}

}  // namespace

big_int_evaluation big_int_evaluate(const string& expression)
{
    return evaluateCore(expression, false);
}

big_int_evaluation big_int_evaluate_traced(const string& expression)
{
    return evaluateCore(expression, true);
}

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
        big_int_evaluation result = big_int_evaluate(expression);
        if (result.status == 0) {
            cout << "计算结果： ";
            big_int_print(cout, result.value);
            cout << endl;
            return;
        }
        cerr << "错误: " << result.error << endl;
    }
}
