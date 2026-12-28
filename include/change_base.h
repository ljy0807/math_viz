#pragma once
#include <string>
#include <vector>

const int MIN_BASE = 2;
const int MAX_BASE = 36;

enum radix_status {
    RADIX_OK = 0,
    RADIX_INVALID_BASE = 1,
    RADIX_INVALID_CASE = 2,
    RADIX_INVALID_NUMBER = 3,
    RADIX_EMPTY = 4,
    RADIX_OVERFLOW = 5
};

struct radix_decode_step {
    char digit = '0';
    int digitValue = 0;
    int power = 0;
    std::string runningDec;
};

struct radix_encode_step {
    std::string dividend;
    int base = 10;
    std::string quotient;
    int remainder = 0;
    char digit = '0';
};

struct radix_trace_result {
    int status = RADIX_EMPTY;
    std::string input;
    int inBase = 10;
    int outBase = 10;
    int letterCase = 1;
    bool negative = false;
    std::string decimalValue;
    std::string value;
    std::vector<radix_decode_step> decodeSteps;
    std::vector<radix_encode_step> encodeSteps;
};

// 纯函数：把 number 从 inBase 转为 outBase（2..36）；letterCase 1 大写、2 小写。
int convert_radix(const std::string& number, int inBase, int outBase, int letterCase, std::string& result);
radix_trace_result convert_radix_traced(const std::string& number, int inBase, int outBase, int letterCase);
const char* radix_status_message(int status);
void displayErrorMessage(const std::string& msg);
void changeBase();
