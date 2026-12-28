// high_pre_com.h：高精度整数模块的接口声明
// 本模块只使用普通结构体、数据和自由函数，不使用类、成员函数、
// 运算符重载、继承或多态；具体实现在 src/high_pre_com.cpp。
#ifndef MATH_VIZ_HIGH_PRE_COM_H
#define MATH_VIZ_HIGH_PRE_COM_H

#include <istream>
#include <ostream>
#include <string>
#include <vector>

// 输入规模上限：解析器本身是迭代实现，不占用调用栈；限额用于防止病态输入耗尽内存或时间。
constexpr size_t MAX_BIG_EXPRESSION_LENGTH = 4096;
constexpr size_t MAX_BIG_OPERATOR_DEPTH = 512;
constexpr size_t MAX_BIG_TRACE_STEPS = 256;

// 高精度整数的纯数据结构（不是对象，也没有成员函数）。
// digits 按十进制位逆序保存，digits[0] 是个位；negative 表示是否为负数。
// 约定：零统一表示为 digits == {0} 且 negative == false。
struct big_int {
    std::vector<int> digits{0};
    bool negative = false;
};

struct big_int_trace_step {
    int step = 0;
    std::string op;
    std::string left;
    std::string right;
    std::string result;
    int valueStackSize = 0;
    int opStackSize = 0;
};

// 表达式求值状态：0 表示成功，非零表示输入错误，不属于数学运算异常。
struct big_int_evaluation {
    int status = 1;
    big_int value;
    std::string error;
    int totalSteps = 0;
    std::vector<big_int_trace_step> steps;
};

// 把十进制文本转换为高精度整数。
big_int big_int_from_string(const std::string& text);
// 把高精度整数转换为十进制文本。
std::string big_int_to_string(const big_int& value);
// 纯函数桥接：对完整表达式求值，不读写 cin/cout，也不抛异常给界面层。
big_int_evaluation big_int_evaluate(const std::string& expression);
big_int_evaluation big_int_evaluate_traced(const std::string& expression);

// 用普通 int 得到高精度整数，例如 big_int_from_int(-12)。
big_int big_int_from_int(int value);

// 判断 value 是否为零。
bool big_int_is_zero(const big_int& value);

// 去掉高位多余的零，并保证零的 negative 为 false。
void big_int_normalize(big_int& value);

// 比较 left 和 right：left 小于、等于、大于 right 时分别返回 -1、0、1。
int big_int_compare(const big_int& left, const big_int& right);

// 高精度加、减、乘、除和取相反数；除法向零截断。
big_int big_int_add(const big_int& left, const big_int& right);
big_int big_int_sub(const big_int& left, const big_int& right);
big_int big_int_mul(const big_int& left, const big_int& right);
big_int big_int_div(const big_int& left, const big_int& right);
big_int big_int_neg(const big_int& value);

// 从输入流读入一个十进制整数（支持负号，不识别小数点）。
// 读取并解析成功返回 true；value 只在成功时被改写。
bool big_int_read(std::istream& input, big_int& value);

// 把 value 以十进制写到输出流。
void big_int_print(std::ostream& output, const big_int& value);

// 对两个高精度整数执行 +、-、*、/ 中的一个运算。
big_int applyOp(const big_int& left, const big_int& right, char op);

// 读入一行高精度表达式，按四则运算和括号优先级求值并输出结果。
void evaluateExpression();

#endif  // MATH_VIZ_HIGH_PRE_COM_H
