// math_viz_glue.cpp — 结构化 C ABI 适配层（ABI v2 兼容 + ABI v3 批量过程快照 + Float64 线性内存缓冲）。
// 所有数学、数值分析、误差评估与账号业务均由最终 src/*.cpp 的纯函数执行；本文件只做：
//   1. 严格解析受信任界面传入的制表符分隔字段；
//   2. 调用 src 中对应的纯函数；
//   3. 把结果序列化为带状态码的 JSON 或写入 WASM 线性内存 Float64 缓冲。
#include <emscripten/emscripten.h>

#include <algorithm>
#include <cctype>
#include <cerrno>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <iomanip>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

#include "change_base.h"
#include "def_int.h"
#include "diff.h"
#include "e.h"
#include "find_mp.h"
#include "find_zerop.h"
#include "high_pre_com.h"
#include "main_menu.h"
#include "matrix.h"
#include "pi.h"
#include "sol_lin_equ.h"
#include "sol_qua_equ.h"

#ifndef MV_SOURCE_HASH
#define MV_SOURCE_HASH "unversioned"
#endif

#ifndef MV_TOOLCHAIN
#define MV_TOOLCHAIN "unknown"
#endif

static std::string g_dispatch_response;
static constexpr int MAX_CURVE_SAMPLES = 4096;
static double g_curve_buffer[MAX_CURVE_SAMPLES * 2];

static std::string json_escape(const std::string& text)
{
    std::ostringstream out;
    for (size_t i = 0; i < text.size(); ++i) {
        unsigned char c = static_cast<unsigned char>(text[i]);
        switch (c) {
        case '"': out << "\\\""; break;
        case '\\': out << "\\\\"; break;
        case '\b': out << "\\b"; break;
        case '\f': out << "\\f"; break;
        case '\n': out << "\\n"; break;
        case '\r': out << "\\r"; break;
        case '\t': out << "\\t"; break;
        default:
            if (c < 0x20) {
                const char* hex = "0123456789abcdef";
                out << "\\u00" << hex[(c >> 4) & 15] << hex[c & 15];
            } else {
                out << static_cast<char>(c);
            }
        }
    }
    return out.str();
}

static std::string json_string(const std::string& text)
{
    return "\"" + json_escape(text) + "\"";
}

static std::string json_number(double value)
{
    if (!std::isfinite(value)) return "null";
    std::ostringstream out;
    out << std::setprecision(17) << value;
    return out.str();
}

static std::string json_string_array(const std::vector<std::string>& items)
{
    std::ostringstream out;
    out << '[';
    for (size_t i = 0; i < items.size(); ++i) {
        if (i) out << ',';
        out << json_string(items[i]);
    }
    out << ']';
    return out.str();
}

static std::string json_number_array(const std::vector<double>& items)
{
    std::ostringstream out;
    out << '[';
    for (size_t i = 0; i < items.size(); ++i) {
        if (i) out << ',';
        out << json_number(items[i]);
    }
    out << ']';
    return out.str();
}

static std::string failure(int status, const std::string& message)
{
    std::ostringstream out;
    out << "{\"status\":" << status << ",\"message\":" << json_string(message) << "}";
    return out.str();
}

static std::vector<std::string> split_tabs(const std::string& text)
{
    std::vector<std::string> fields;
    size_t start = 0;
    while (true) {
        size_t position = text.find('\t', start);
        if (position == std::string::npos) {
            fields.push_back(text.substr(start));
            break;
        }
        fields.push_back(text.substr(start, position - start));
        start = position + 1;
    }
    return fields;
}

// 严格十进制浮点语法校验：拒绝前后空白、十六进制浮点(0x...)及 inf/nan 文本（统一前后端解析语义）。
static bool is_strict_decimal_float(const std::string& token)
{
    if (token.empty()) return false;
    size_t i = 0;
    if (token[i] == '+' || token[i] == '-') ++i;
    bool hasDigits = false;
    while (i < token.size() && token[i] >= '0' && token[i] <= '9') {
        hasDigits = true;
        ++i;
    }
    if (i < token.size() && token[i] == '.') {
        ++i;
        while (i < token.size() && token[i] >= '0' && token[i] <= '9') {
            hasDigits = true;
            ++i;
        }
    }
    if (!hasDigits) return false;
    if (i < token.size() && (token[i] == 'e' || token[i] == 'E')) {
        ++i;
        if (i < token.size() && (token[i] == '+' || token[i] == '-')) ++i;
        bool hasExp = false;
        while (i < token.size() && token[i] >= '0' && token[i] <= '9') {
            hasExp = true;
            ++i;
        }
        if (!hasExp) return false;
    }
    return i == token.size();
}

static bool parse_double(const std::string& token, double& value)
{
    if (!is_strict_decimal_float(token)) return false;
    errno = 0;
    char* end = nullptr;
    value = std::strtod(token.c_str(), &end);
    return end != token.c_str() && *end == '\0' && std::isfinite(value);
}

static bool parse_long_long(const std::string& token, long long& value)
{
    if (token.empty()) return false;
    size_t start = (token[0] == '-' || token[0] == '+') ? 1 : 0;
    if (start >= token.size()) return false;
    for (size_t i = start; i < token.size(); ++i) {
        if (token[i] < '0' || token[i] > '9') return false;
    }
    errno = 0;
    char* end = nullptr;
    value = std::strtoll(token.c_str(), &end, 10);
    return errno != ERANGE && end != token.c_str() && *end == '\0';
}

static bool parse_int(const std::string& token, int& value)
{
    long long wide = 0;
    if (!parse_long_long(token, wide)) return false;
    if (wide < std::numeric_limits<int>::min() || wide > std::numeric_limits<int>::max()) return false;
    value = static_cast<int>(wide);
    return true;
}

static std::string dispatch_info()
{
    std::ostringstream out;
    out << "{\"status\":0,\"api\":2,\"apiMinor\":3,\"product\":\"math_viz\",\"title\":\"数学谐振实验室\","
        << "\"sourceHash\":" << json_string(MV_SOURCE_HASH)
        << ",\"toolchain\":" << json_string(MV_TOOLCHAIN)
        << ",\"capabilities\":[\"batch-v3\",\"linear-memory-f64\"]"
        << ",\"accountCapacity\":" << MAX_ACCOUNT_COUNT
        << ",\"limits\":{\"matrix\":" << MAX_MATRIX_DIMENSION
        << ",\"linear\":" << MAX_LINEAR_ORDER
        << ",\"integration\":" << MAX_PRECISION
        << ",\"expression\":" << MAX_BIG_EXPRESSION_LENGTH
        << ",\"curveSamples\":" << MAX_CURVE_SAMPLES << "}}";
    return out.str();
}

static std::string dispatch_auth(const std::string& operation, const std::string& args)
{
    std::vector<std::string> fields = split_tabs(args);
    if (operation == "auth.reload") {
        int status = load_accounts_from_file();
        std::ostringstream out;
        out << "{\"status\":" << status << ",\"count\":" << account_count
            << ",\"message\":" << json_string(account_status_message(status)) << "}";
        return out.str();
    }
    if (operation == "auth.login") {
        if (fields.size() != 2) return failure(1, "登录请求格式无效");
        int status = account_login(fields[0], fields[1]);
        std::ostringstream out;
        out << "{\"status\":" << status << ",\"message\":" << json_string(account_status_message(status)) << "}";
        return out.str();
    }
    if (operation == "auth.register") {
        if (fields.size() != 3) return failure(1, "注册请求格式无效");
        int status = account_register(fields[0], fields[1], fields[2]);
        std::ostringstream out;
        out << "{\"status\":" << status << ",\"count\":" << account_count
            << ",\"message\":" << json_string(account_status_message(status)) << "}";
        return out.str();
    }
    return failure(127, "未知账号操作");
}

static std::string dispatch_e(const std::string& operation, const std::string& args)
{
    int n = 0;
    if (!parse_int(args, n)) return failure(1, "e 的阶数必须为整数");
    if (operation == "e.frame") {
        e_series_frame frame;
        if (!e_series_at(n, frame)) return failure(1, "e 的阶数必须在 1 到 20 之间");
        std::ostringstream out;
        out << "{\"status\":0,\"n\":" << n << ",\"value\":" << json_number(frame.value)
            << ",\"term\":" << json_number(frame.term) << "}";
        return out.str();
    }
    if (operation == "e.batch") {
        if (n < 1 || n > MAX_E_ORDER) return failure(1, "e 的阶数必须在 1 到 20 之间");
        std::vector<e_series_frame> frames = e_series_batch(n);
        std::ostringstream out;
        out << "{\"status\":0,\"exactE\":" << json_number(static_cast<double>(std::expl(1.0L))) << ",\"frames\":[";
        for (size_t i = 0; i < frames.size(); ++i) {
            if (i) out << ',';
            out << "{\"n\":" << frames[i].n
                << ",\"value\":" << json_number(frames[i].value)
                << ",\"term\":" << json_number(frames[i].term)
                << ",\"absError\":" << json_number(frames[i].absError) << "}";
        }
        out << "]}";
        return out.str();
    }
    return failure(127, "未知 e 操作");
}

static std::string dispatch_pi(const std::string& operation, const std::string& args)
{
    if (operation == "pi.batch") {
        std::vector<std::string> fields = split_tabs(args);
        if (fields.size() != 2) return failure(1, "π 批量请求格式无效");
        int maxSides = 0, maxTerms = 0;
        if (!parse_int(fields[0], maxSides) || !parse_int(fields[1], maxTerms)) {
            return failure(1, "π 批量参数必须为整数");
        }
        std::vector<pi_frame> inscribed = pi_inscribed_batch(maxSides);
        std::vector<pi_frame> leibniz = pi_leibniz_batch(maxTerms);
        if (inscribed.empty() || leibniz.empty()) {
            return failure(1, "割圆边数需在 3..1000000，Leibniz 项数需在 1..100000000");
        }
        std::ostringstream out;
        out << "{\"status\":0,\"exactPi\":" << json_number(exact_pi_value()) << ",\"inscribed\":[";
        for (size_t i = 0; i < inscribed.size(); ++i) {
            if (i) out << ',';
            out << "{\"n\":" << inscribed[i].n
                << ",\"value\":" << json_number(inscribed[i].value)
                << ",\"absError\":" << json_number(inscribed[i].absError) << "}";
        }
        out << "],\"leibniz\":[";
        for (size_t i = 0; i < leibniz.size(); ++i) {
            if (i) out << ',';
            out << "{\"n\":" << leibniz[i].n
                << ",\"value\":" << json_number(leibniz[i].value)
                << ",\"absError\":" << json_number(leibniz[i].absError) << "}";
        }
        out << "]}";
        return out.str();
    }
    int n = 0;
    if (!parse_int(args, n)) return failure(1, "π 算法参数必须为整数");
    double value = std::numeric_limits<double>::quiet_NaN();
    if (operation == "pi.leibniz") {
        value = leibniz_pi_value(n);
        if (!std::isfinite(value)) return failure(1, "Leibniz 项数必须在 1 到 100000000 之间");
    } else if (operation == "pi.inscribed") {
        value = inscribed_pi_value(n);
        if (!std::isfinite(value)) return failure(1, "内接正多边形边数必须在 3 到 1000000 之间");
    } else {
        return failure(127, "未知 π 操作");
    }
    std::ostringstream out;
    out << "{\"status\":0,\"n\":" << n << ",\"value\":" << json_number(value) << "}";
    return out.str();
}

static std::string dispatch_eval(const std::string& args)
{
    std::vector<std::string> fields = split_tabs(args);
    if (fields.size() != 3) return failure(1, "函数求值请求格式无效");
    int id = 0;
    double x = 0.0;
    if (!parse_int(fields[1], id) || !parse_double(fields[2], x)) return failure(1, "函数求值参数无效");
    double (*func)(double) = nullptr;
    if (fields[0] == "integrand") func = integrand_by_id(id);
    else if (fields[0] == "extremum") func = extremum_function_by_id(id);
    else if (fields[0] == "zero") func = zero_function_by_id(id);
    if (!func) return failure(1, "未知的函数编号");
    double value = func(x);
    std::ostringstream out;
    out << "{\"status\":0,\"value\":" << json_number(value) << "}";
    return out.str();
}

static std::string dispatch_integral(const std::string& operation, const std::string& args)
{
    std::vector<std::string> fields = split_tabs(args);
    if (operation == "integral.solve") {
        if (fields.size() != 4) return failure(1, "定积分请求格式无效");
        int id = 0, n = 0;
        double a = 0.0, b = 0.0;
        if (!parse_int(fields[0], id) || !parse_double(fields[1], a) || !parse_double(fields[2], b) || !parse_int(fields[3], n)) {
            return failure(INTEGRAL_INVALID_ARGUMENT, integration_status_message(INTEGRAL_INVALID_ARGUMENT));
        }
        double (*func)(double) = integrand_by_id(id);
        if (!func) return failure(INTEGRAL_INVALID_ARGUMENT, "未知的被积函数编号");
        integration_result result = integrate_midpoint(func, a, b, n);
        if (result.status != INTEGRAL_OK) return failure(result.status, integration_status_message(result.status));
        std::ostringstream out;
        out << "{\"status\":0,\"id\":" << id << ",\"a\":" << json_number(a) << ",\"b\":" << json_number(b)
            << ",\"n\":" << n << ",\"value\":" << json_number(result.value) << "}";
        return out.str();
    }
    if (operation == "integral.slice") {
        if (fields.size() != 5) return failure(1, "积分切片请求格式无效");
        int id = 0, n = 0, index = 0;
        double a = 0.0, b = 0.0;
        if (!parse_int(fields[0], id) || !parse_double(fields[1], a) || !parse_double(fields[2], b)
            || !parse_int(fields[3], n) || !parse_int(fields[4], index)) {
            return failure(INTEGRAL_INVALID_ARGUMENT, integration_status_message(INTEGRAL_INVALID_ARGUMENT));
        }
        double (*func)(double) = integrand_by_id(id);
        if (!func) return failure(INTEGRAL_INVALID_ARGUMENT, "未知的被积函数编号");
        integration_slice slice = integration_slice_at(func, a, b, n, index);
        if (slice.status != INTEGRAL_OK) return failure(slice.status, integration_status_message(slice.status));
        std::ostringstream out;
        out << "{\"status\":0,\"x\":" << json_number(slice.x) << ",\"width\":" << json_number(slice.width)
            << ",\"value\":" << json_number(slice.value) << "}";
        return out.str();
    }
    if (operation == "integral.batch") {
        if (fields.size() != 4) return failure(1, "定积分批量请求格式无效");
        int id = 0, n = 0;
        double a = 0.0, b = 0.0;
        if (!parse_int(fields[0], id) || !parse_double(fields[1], a) || !parse_double(fields[2], b) || !parse_int(fields[3], n)) {
            return failure(INTEGRAL_INVALID_ARGUMENT, integration_status_message(INTEGRAL_INVALID_ARGUMENT));
        }
        double (*func)(double) = integrand_by_id(id);
        if (!func) return failure(INTEGRAL_INVALID_ARGUMENT, "未知的被积函数编号");
        integration_result midFinal = integrate_midpoint(func, a, b, n);
        if (midFinal.status != INTEGRAL_OK) return failure(midFinal.status, integration_status_message(midFinal.status));
        integration_result trapFinal = integrate_trapezoid(func, a, b, n);
        integration_result simpFinal = integrate_simpson(func, a, b, n);
        double exactVal = 0.0;
        bool hasExact = exact_integral_reference(id, a, b, exactVal);

        // 构造竞速档位序列（一次调用返回全部过程帧与三法误差）
        static const int baseLevels[] = {2, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 256, 512, 1024};
        std::vector<int> levels;
        for (int lv : baseLevels) {
            if (lv <= n) levels.push_back(lv);
        }
        if (levels.empty() || levels.back() != n) levels.push_back(n);

        // 若目标 n 过大（> 256），切片可视化上限为 128 均匀采样，主数值仍为完整 n 精确结果。
        std::ostringstream out;
        out << "{\"status\":0,\"id\":" << id << ",\"a\":" << json_number(a) << ",\"b\":" << json_number(b)
            << ",\"n\":" << n << ",\"hasExact\":" << (hasExact ? "true" : "false")
            << ",\"exact\":" << (hasExact ? json_number(exactVal) : "null")
            << ",\"midpoint\":" << json_number(midFinal.value)
            << ",\"trapezoid\":" << (trapFinal.status == INTEGRAL_OK ? json_number(trapFinal.value) : "null")
            << ",\"simpson\":" << (simpFinal.status == INTEGRAL_OK ? json_number(simpFinal.value) : "null")
            << ",\"simpsonEffectiveN\":" << simpFinal.effectiveN
            << ",\"race\":[";
        for (size_t li = 0; li < levels.size(); ++li) {
            int k = levels[li];
            integration_result mk = integrate_midpoint(func, a, b, k);
            integration_result tk = integrate_trapezoid(func, a, b, k);
            integration_result sk = integrate_simpson(func, a, b, k);
            if (li) out << ',';
            out << "{\"n\":" << k
                << ",\"midVal\":" << (mk.status == INTEGRAL_OK ? json_number(mk.value) : "null")
                << ",\"midErr\":" << (hasExact && mk.status == INTEGRAL_OK ? json_number(std::fabs(mk.value - exactVal)) : "null")
                << ",\"trapVal\":" << (tk.status == INTEGRAL_OK ? json_number(tk.value) : "null")
                << ",\"trapErr\":" << (hasExact && tk.status == INTEGRAL_OK ? json_number(std::fabs(tk.value - exactVal)) : "null")
                << ",\"simpVal\":" << (sk.status == INTEGRAL_OK ? json_number(sk.value) : "null")
                << ",\"simpErr\":" << (hasExact && sk.status == INTEGRAL_OK ? json_number(std::fabs(sk.value - exactVal)) : "null")
                << ",\"simpN\":" << sk.effectiveN
                << ",\"slices\":[";
            int sliceCount = std::min(k, 128);
            for (int si = 0; si < sliceCount; ++si) {
                integration_slice sl = integration_slice_at(func, a, b, sliceCount, si);
                if (si) out << ',';
                if (sl.status == INTEGRAL_OK) {
                    out << "{\"x\":" << json_number(sl.x) << ",\"w\":" << json_number(sl.width)
                        << ",\"y\":" << json_number(sl.value) << "}";
                } else {
                    out << "{\"x\":null,\"w\":null,\"y\":null}";
                }
            }
            out << "]}";
        }
        out << "]}";
        return out.str();
    }
    return failure(127, "未知定积分操作");
}

static std::string dispatch_derivative(const std::string& operation, const std::string& args)
{
    std::vector<std::string> fields = split_tabs(args);
    if (fields.size() != 3) return failure(1, "求导请求格式无效");
    int id = 0;
    double x = 0.0, h = 0.0;
    if (!parse_int(fields[0], id) || !parse_double(fields[1], x) || !parse_double(fields[2], h)) {
        return failure(DERIVATIVE_INVALID_ARGUMENT, derivative_status_message(DERIVATIVE_INVALID_ARGUMENT));
    }
    if (operation == "derivative.solve") {
        derivative_result answer = differentiate_by_id(id, x, h);
        if (answer.status != DERIVATIVE_OK) return failure(answer.status, derivative_status_message(answer.status));
        std::ostringstream out;
        out << "{\"status\":0,\"id\":" << id << ",\"x\":" << json_number(x) << ",\"h\":" << json_number(h)
            << ",\"value\":" << json_number(answer.value)
            << ",\"leftPoint\":" << json_number(answer.leftPoint) << ",\"rightPoint\":" << json_number(answer.rightPoint)
            << ",\"leftValue\":" << json_number(answer.leftValue) << ",\"rightValue\":" << json_number(answer.rightValue) << "}";
        return out.str();
    }
    if (operation == "derivative.batch") {
        derivative_trace_result trace = differentiate_trace(id, x, h);
        if (trace.target.status != DERIVATIVE_OK) {
            return failure(trace.target.status, derivative_status_message(trace.target.status));
        }
        std::ostringstream out;
        out << "{\"status\":0,\"id\":" << id << ",\"x\":" << json_number(x) << ",\"h\":" << json_number(h)
            << ",\"value\":" << json_number(trace.target.value)
            << ",\"centerValue\":" << json_number(trace.centerValue)
            << ",\"hasExact\":" << (trace.hasExact ? "true" : "false")
            << ",\"exact\":" << (trace.hasExact ? json_number(trace.exactValue) : "null")
            << ",\"leftPoint\":" << json_number(trace.target.leftPoint)
            << ",\"rightPoint\":" << json_number(trace.target.rightPoint)
            << ",\"leftValue\":" << json_number(trace.target.leftValue)
            << ",\"rightValue\":" << json_number(trace.target.rightValue)
            << ",\"frames\":[";
        for (size_t i = 0; i < trace.frames.size(); ++i) {
            const derivative_step& st = trace.frames[i];
            if (i) out << ',';
            out << "{\"h\":" << json_number(st.h) << ",\"value\":" << json_number(st.value)
                << ",\"leftPoint\":" << json_number(st.leftPoint) << ",\"rightPoint\":" << json_number(st.rightPoint)
                << ",\"leftValue\":" << json_number(st.leftValue) << ",\"rightValue\":" << json_number(st.rightValue)
                << ",\"absError\":" << (st.hasExact ? json_number(st.absError) : "null") << "}";
        }
        out << "],\"errorSweep\":[";
        for (size_t i = 0; i < trace.errorSweep.size(); ++i) {
            const derivative_sweep_point& pt = trace.errorSweep[i];
            if (i) out << ',';
            out << "{\"h\":" << json_number(pt.h) << ",\"value\":" << json_number(pt.value)
                << ",\"absError\":" << json_number(pt.absError) << "}";
        }
        out << "]}";
        return out.str();
    }
    return failure(127, "未知求导操作");
}

static std::string dispatch_zero(const std::string& operation, const std::string& args)
{
    if (operation != "zero.solve" && operation != "zero.batch") return failure(127, "未知零点操作");
    std::vector<std::string> fields = split_tabs(args);
    if (fields.size() != 3) return failure(1, "零点请求格式无效");
    int id = 0;
    double a = 0.0, b = 0.0;
    if (!parse_int(fields[0], id) || !parse_double(fields[1], a) || !parse_double(fields[2], b)) {
        return failure(ZERO_INVALID_INTERVAL, zero_status_message(ZERO_INVALID_INTERVAL));
    }
    double (*func)(double) = zero_function_by_id(id);
    if (!func) return failure(ZERO_INVALID_INTERVAL, "未知的零点函数编号");
    zero_result result = locate_zero(func, a, b);
    if (result.status != ZERO_OK && result.status != ZERO_NOT_CONVERGED) {
        return failure(result.status, zero_status_message(result.status));
    }
    std::ostringstream out;
    out << "{\"status\":" << result.status << ",\"message\":" << json_string(zero_status_message(result.status))
        << ",\"root\":" << json_number(result.root) << ",\"residual\":" << json_number(result.residual)
        << ",\"iterations\":" << result.iterations << ",\"steps\":[";
    for (size_t i = 0; i < result.steps.size(); ++i) {
        if (i) out << ',';
        const bisection_step& step = result.steps[i];
        out << "{\"left\":" << json_number(step.left) << ",\"right\":" << json_number(step.right)
            << ",\"mid\":" << json_number(step.mid) << ",\"fmid\":" << json_number(step.fmid)
            << ",\"width\":" << json_number(step.width) << "}";
    }
    out << "]}";
    return out.str();
}

static std::string dispatch_extremum(const std::string& operation, const std::string& args)
{
    if (operation != "extremum.solve" && operation != "extremum.batch") return failure(127, "未知极值操作");
    std::vector<std::string> fields = split_tabs(args);
    if (fields.size() != 4) return failure(1, "极值请求格式无效");
    int id = 0, seekMinimum = 0;
    double a = 0.0, b = 0.0;
    if (!parse_int(fields[0], id) || !parse_int(fields[1], seekMinimum)
        || !parse_double(fields[2], a) || !parse_double(fields[3], b)) {
        return failure(EXTREMUM_INVALID_ARGUMENT, extremum_status_message(EXTREMUM_INVALID_ARGUMENT));
    }
    double (*func)(double) = extremum_function_by_id(id);
    if (!func) return failure(EXTREMUM_INVALID_ARGUMENT, "未知的极值函数编号");
    if (operation == "extremum.solve") {
        extremum_result answer = optimize_extremum(func, seekMinimum, a, b);
        if (answer.status != EXTREMUM_OK) return failure(answer.status, extremum_status_message(answer.status));
        std::ostringstream out;
        out << "{\"status\":0,\"id\":" << id << ",\"mode\":" << seekMinimum
            << ",\"x\":" << json_number(answer.x) << ",\"value\":" << json_number(answer.value)
            << ",\"evaluations\":" << answer.evaluations << "}";
        return out.str();
    }
    extremum_trace_result trace = trace_extremum(func, seekMinimum, a, b);
    if (trace.optimal.status != EXTREMUM_OK) {
        return failure(trace.optimal.status, extremum_status_message(trace.optimal.status));
    }
    std::ostringstream out;
    out << "{\"status\":0,\"id\":" << id << ",\"mode\":" << seekMinimum
        << ",\"x\":" << json_number(trace.optimal.x) << ",\"value\":" << json_number(trace.optimal.value)
        << ",\"evaluations\":" << trace.optimal.evaluations << ",\"steps\":[";
    for (size_t i = 0; i < trace.steps.size(); ++i) {
        const extremum_step& st = trace.steps[i];
        if (i) out << ',';
        out << "{\"left\":" << json_number(st.left) << ",\"right\":" << json_number(st.right)
            << ",\"x1\":" << json_number(st.x1) << ",\"x2\":" << json_number(st.x2)
            << ",\"f1\":" << json_number(st.f1) << ",\"f2\":" << json_number(st.f2)
            << ",\"bestX\":" << json_number(st.bestX) << ",\"bestF\":" << json_number(st.bestF) << "}";
    }
    out << "]}";
    return out.str();
}

static std::string dispatch_linear(const std::string& operation, const std::string& args)
{
    if (operation != "linear.solve" && operation != "linear.batch") return failure(127, "未知线性方程组操作");
    std::vector<std::string> fields = split_tabs(args);
    int n = 0;
    if (fields.empty() || !parse_int(fields[0], n) || n <= 0 || n > MAX_LINEAR_ORDER) {
        return failure(LINEAR_INVALID_ARGUMENT, linear_status_message(LINEAR_INVALID_ARGUMENT));
    }
    size_t expected = 1 + static_cast<size_t>(n) * static_cast<size_t>(n) + static_cast<size_t>(n);
    if (fields.size() != expected) return failure(LINEAR_INVALID_ARGUMENT, "线性方程组参数个数与阶数不一致");
    std::vector<std::vector<double>> A(static_cast<size_t>(n), std::vector<double>(static_cast<size_t>(n), 0.0));
    std::vector<double> b(static_cast<size_t>(n), 0.0);
    size_t cursor = 1;
    for (int i = 0; i < n; ++i) {
        for (int j = 0; j < n; ++j) {
            if (!parse_double(fields[cursor++], A[static_cast<size_t>(i)][static_cast<size_t>(j)])) {
                return failure(LINEAR_INVALID_ARGUMENT, "系数矩阵包含无效数字");
            }
        }
    }
    for (int i = 0; i < n; ++i) {
        if (!parse_double(fields[cursor++], b[static_cast<size_t>(i)])) {
            return failure(LINEAR_INVALID_ARGUMENT, "常数项包含无效数字");
        }
    }
    if (operation == "linear.solve") {
        std::vector<double> x;
        int status = solve_linear_system(n, A, b, x);
        if (status != LINEAR_OK) return failure(status, linear_status_message(status));
        std::ostringstream out;
        out << "{\"status\":0,\"n\":" << n << ",\"x\":" << json_number_array(x) << "}";
        return out.str();
    }
    linear_trace_result trace = solve_linear_system_traced(n, A, b);
    if (trace.status != LINEAR_OK) return failure(trace.status, linear_status_message(trace.status));
    std::ostringstream out;
    out << "{\"status\":0,\"n\":" << trace.n << ",\"x\":" << json_number_array(trace.x)
        << ",\"maxResidual\":" << json_number(trace.maxResidual)
        << ",\"relativeResidual\":" << json_number(trace.relativeResidual)
        << ",\"hasDeterminant\":" << (trace.hasDeterminant ? "true" : "false")
        << ",\"determinant\":" << (trace.hasDeterminant ? json_number(trace.determinant) : "null")
        << ",\"steps\":[";
    for (size_t i = 0; i < trace.steps.size(); ++i) {
        const linear_elim_step& st = trace.steps[i];
        if (i) out << ',';
        out << "{\"phase\":" << json_string(st.phase)
            << ",\"pivotCol\":" << st.pivotCol
            << ",\"pivotRow\":" << st.pivotRow
            << ",\"targetRow\":" << st.targetRow
            << ",\"factor\":" << json_number(st.factor)
            << ",\"augMatrix\":" << json_number_array(st.augMatrix)
            << ",\"partialX\":" << json_number_array(st.partialX) << "}";
    }
    out << "],\"planes\":[";
    for (size_t i = 0; i < trace.planes.size(); ++i) {
        const plane_3d& pl = trace.planes[i];
        if (i) out << ',';
        out << "{\"a\":" << json_number(pl.a) << ",\"b\":" << json_number(pl.b)
            << ",\"c\":" << json_number(pl.c) << ",\"d\":" << json_number(pl.d)
            << ",\"nx\":" << json_number(pl.nx) << ",\"ny\":" << json_number(pl.ny)
            << ",\"nz\":" << json_number(pl.nz) << "}";
    }
    out << "],\"lines\":[";
    for (size_t i = 0; i < trace.lines.size(); ++i) {
        const line_3d& ln = trace.lines[i];
        if (i) out << ',';
        out << "{\"valid\":" << (ln.valid ? "true" : "false")
            << ",\"planeI\":" << ln.planeI << ",\"planeJ\":" << ln.planeJ
            << ",\"px\":" << json_number(ln.px) << ",\"py\":" << json_number(ln.py) << ",\"pz\":" << json_number(ln.pz)
            << ",\"dx\":" << json_number(ln.dx) << ",\"dy\":" << json_number(ln.dy) << ",\"dz\":" << json_number(ln.dz) << "}";
    }
    out << "]}";
    return out.str();
}

static std::string dispatch_quadratic(const std::string& operation, const std::string& args)
{
    if (operation != "quadratic.solve" && operation != "quadratic.batch") return failure(127, "未知二次方程操作");
    std::vector<std::string> fields = split_tabs(args);
    double a = 0.0, b = 0.0, c = 0.0;
    if (fields.size() != 3 || !parse_double(fields[0], a) || !parse_double(fields[1], b) || !parse_double(fields[2], c)) {
        return failure(QUADRATIC_INVALID_COEFFICIENT, quadratic_status_message(QUADRATIC_INVALID_COEFFICIENT));
    }
    if (operation == "quadratic.solve") {
        quadratic_roots roots = quadratic_solve(a, b, c);
        if (roots.status != QUADRATIC_OK) return failure(roots.status, quadratic_status_message(roots.status));
        std::ostringstream out;
        out << "{\"status\":0,\"a\":" << json_number(a) << ",\"b\":" << json_number(b) << ",\"c\":" << json_number(c)
            << ",\"kind\":" << roots.kind
            << ",\"re1\":" << json_number(roots.re1) << ",\"im1\":" << json_number(roots.im1)
            << ",\"re2\":" << json_number(roots.re2) << ",\"im2\":" << json_number(roots.im2) << "}";
        return out.str();
    }
    quadratic_analysis info = quadratic_analyze(a, b, c);
    if (info.roots.status != QUADRATIC_OK) return failure(info.roots.status, quadratic_status_message(info.roots.status));
    std::ostringstream out;
    out << "{\"status\":0,\"a\":" << json_number(a) << ",\"b\":" << json_number(b) << ",\"c\":" << json_number(c)
        << ",\"kind\":" << info.roots.kind
        << ",\"re1\":" << json_number(info.roots.re1) << ",\"im1\":" << json_number(info.roots.im1)
        << ",\"re2\":" << json_number(info.roots.re2) << ",\"im2\":" << json_number(info.roots.im2)
        << ",\"discriminantFinite\":" << (info.discriminantFinite ? "true" : "false")
        << ",\"discriminant\":" << (info.discriminantFinite ? json_number(info.discriminant) : "null")
        << ",\"vertexFinite\":" << (info.vertexFinite ? "true" : "false")
        << ",\"vertexX\":" << (info.vertexFinite ? json_number(info.vertexX) : "null")
        << ",\"vertexY\":" << (info.vertexFinite ? json_number(info.vertexY) : "null")
        << ",\"residual1\":" << json_number(info.residual1)
        << ",\"residual2\":" << json_number(info.residual2) << "}";
    return out.str();
}

static std::string matrix_json(int status, const Matrix& result)
{
    if (status != MATRIX_OK) return failure(status, matrix_status_message(status));
    std::ostringstream out;
    out << "{\"status\":0,\"rows\":" << result.size() << ",\"cols\":" << result.front().size() << ",\"values\":[";
    bool first = true;
    for (size_t i = 0; i < result.size(); ++i) {
        for (size_t j = 0; j < result[i].size(); ++j) {
            if (!first) out << ',';
            first = false;
            out << json_string(std::to_string(result[i][j]));
        }
    }
    out << "]}";
    return out.str();
}

static bool read_matrix_entries(const std::vector<std::string>& fields, size_t& cursor, Matrix& matrix)
{
    for (size_t i = 0; i < matrix.size(); ++i) {
        for (size_t j = 0; j < matrix[i].size(); ++j) {
            if (cursor >= fields.size() || !parse_long_long(fields[cursor++], matrix[i][j])) return false;
        }
    }
    return true;
}

static std::string dispatch_matrix(const std::string& operation, const std::string& args)
{
    std::vector<std::string> fields = split_tabs(args);
    if (operation == "matrix.batch") {
        // 格式：op \t r1 \t c1 \t r2 \t c2 \t exponent \t A... \t B...
        if (fields.size() < 6) return failure(MATRIX_INVALID_SHAPE, "矩阵批量请求格式无效");
        const std::string& op = fields[0];
        int r1 = 0, c1 = 0, r2 = 0, c2 = 0;
        long long exp = 0;
        size_t cursor = 1;
        if (!parse_int(fields[cursor++], r1) || !parse_int(fields[cursor++], c1)
            || !parse_int(fields[cursor++], r2) || !parse_int(fields[cursor++], c2)
            || !parse_long_long(fields[cursor++], exp)) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        if (r1 <= 0 || r1 > MAX_MATRIX_DIMENSION || c1 <= 0 || c1 > MAX_MATRIX_DIMENSION) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        bool unary = (op == "transpose" || op == "power");
        if (!unary && (r2 <= 0 || r2 > MAX_MATRIX_DIMENSION || c2 <= 0 || c2 > MAX_MATRIX_DIMENSION)) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        size_t need = 6 + static_cast<size_t>(r1 * c1) + (unary ? 0U : static_cast<size_t>(r2 * c2));
        if (fields.size() != need) return failure(MATRIX_INVALID_SHAPE, "矩阵元素个数与维度不一致");
        Matrix left(static_cast<size_t>(r1), std::vector<long long>(static_cast<size_t>(c1), 0));
        if (!read_matrix_entries(fields, cursor, left)) return failure(MATRIX_INVALID_SHAPE, "矩阵元素不是合法的64位整数");
        Matrix right;
        if (!unary) {
            right.assign(static_cast<size_t>(r2), std::vector<long long>(static_cast<size_t>(c2), 0));
            if (!read_matrix_entries(fields, cursor, right)) return failure(MATRIX_INVALID_SHAPE, "矩阵元素不是合法的64位整数");
        }
        matrix_trace_result trace = matrix_operate_traced(op, left, right, exp);
        if (trace.status != MATRIX_OK) return failure(trace.status, matrix_status_message(trace.status));
        std::ostringstream out;
        out << "{\"status\":0,\"op\":" << json_string(op)
            << ",\"rows\":" << trace.rows << ",\"cols\":" << trace.cols
            << ",\"values\":[";
        bool first = true;
        for (const auto& row : trace.result) {
            for (long long v : row) {
                if (!first) out << ',';
                first = false;
                out << json_string(std::to_string(v));
            }
        }
        out << "],\"isSquare\":" << (trace.isSquare ? "true" : "false")
            << ",\"trace\":" << (trace.isSquare ? json_string(trace.trace) : "null")
            << ",\"hasDeterminant\":" << (trace.hasDeterminant ? "true" : "false")
            << ",\"determinant\":" << (trace.hasDeterminant ? json_number(trace.determinant) : "null")
            << ",\"steps\":[";
        for (size_t i = 0; i < trace.steps.size(); ++i) {
            const matrix_step& st = trace.steps[i];
            if (i) out << ',';
            out << "{\"phase\":" << json_string(st.phase)
                << ",\"row\":" << st.row << ",\"col\":" << st.col
                << ",\"bitIndex\":" << st.bitIndex << ",\"bitValue\":" << st.bitValue
                << ",\"detail\":" << json_string(st.detail)
                << ",\"terms\":" << json_string_array(st.terms)
                << ",\"snapshot\":" << json_string_array(st.snapshot) << "}";
        }
        out << "]}";
        return out.str();
    }

    int rows = 0, cols = 0;
    size_t cursor = 0;
    if (operation == "matrix.multiply" || operation == "matrix.add" || operation == "matrix.subtract") {
        int rowsB = 0, colsB = 0;
        if (fields.size() < 4 || !parse_int(fields[cursor++], rows) || !parse_int(fields[cursor++], cols)
            || !parse_int(fields[cursor++], rowsB) || !parse_int(fields[cursor++], colsB)) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        const int limit = MAX_MATRIX_DIMENSION;
        if (rows <= 0 || rows > limit || cols <= 0 || cols > limit || rowsB <= 0 || rowsB > limit || colsB <= 0 || colsB > limit) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        size_t needed = 4 + static_cast<size_t>(rows * cols) + static_cast<size_t>(rowsB * colsB);
        if (fields.size() != needed) return failure(MATRIX_INVALID_SHAPE, "矩阵元素个数与维度不一致");
        Matrix left(static_cast<size_t>(rows), std::vector<long long>(static_cast<size_t>(cols), 0));
        Matrix right(static_cast<size_t>(rowsB), std::vector<long long>(static_cast<size_t>(colsB), 0));
        if (!read_matrix_entries(fields, cursor, left) || !read_matrix_entries(fields, cursor, right)) {
            return failure(MATRIX_INVALID_SHAPE, "矩阵元素不是合法的64位整数");
        }
        Matrix result;
        int status = MATRIX_OK;
        if (operation == "matrix.multiply") status = matrix_multiply(left, right, result);
        else if (operation == "matrix.add") status = matrix_add_checked(left, right, result);
        else status = matrix_subtract_checked(left, right, result);
        return matrix_json(status, result);
    }
    if (operation == "matrix.transpose") {
        if (fields.size() < 2 || !parse_int(fields[cursor++], rows) || !parse_int(fields[cursor++], cols)) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        if (rows <= 0 || rows > MAX_MATRIX_DIMENSION || cols <= 0 || cols > MAX_MATRIX_DIMENSION
            || fields.size() != 2 + static_cast<size_t>(rows * cols)) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        Matrix matrix(static_cast<size_t>(rows), std::vector<long long>(static_cast<size_t>(cols), 0));
        if (!read_matrix_entries(fields, cursor, matrix)) return failure(MATRIX_INVALID_SHAPE, "矩阵元素不是合法的64位整数");
        Matrix result;
        return matrix_json(matrix_transpose_checked(matrix, result), result);
    }
    if (operation == "matrix.power") {
        long long exponent = 0;
        if (fields.size() < 3 || !parse_int(fields[cursor++], rows) || !parse_int(fields[cursor++], cols)
            || !parse_long_long(fields[cursor++], exponent)) {
            return failure(MATRIX_INVALID_SHAPE, matrix_status_message(MATRIX_INVALID_SHAPE));
        }
        if (rows <= 0 || rows > MAX_MATRIX_DIMENSION || cols != rows
            || fields.size() != 3 + static_cast<size_t>(rows * cols)) {
            return failure(MATRIX_INVALID_SHAPE, "矩阵幂需要边长不超过32的方阵及完整元素");
        }
        Matrix matrix(static_cast<size_t>(rows), std::vector<long long>(static_cast<size_t>(cols), 0));
        if (!read_matrix_entries(fields, cursor, matrix)) return failure(MATRIX_INVALID_SHAPE, "矩阵元素不是合法的64位整数");
        Matrix result;
        return matrix_json(matrix_power_checked(matrix, exponent, result), result);
    }
    return failure(127, "未知矩阵操作");
}

static std::string dispatch_radix(const std::string& operation, const std::string& args)
{
    if (operation != "radix.solve" && operation != "radix.batch") return failure(127, "未知进制操作");
    std::vector<std::string> fields = split_tabs(args);
    int inBase = 0, outBase = 0, letterCase = 0;
    if (fields.size() != 4 || !parse_int(fields[1], inBase) || !parse_int(fields[2], outBase) || !parse_int(fields[3], letterCase)) {
        return failure(RADIX_INVALID_BASE, "进制请求格式无效");
    }
    if (operation == "radix.solve") {
        std::string result;
        int status = convert_radix(fields[0], inBase, outBase, letterCase, result);
        if (status != RADIX_OK) return failure(status, radix_status_message(status));
        std::ostringstream out;
        out << "{\"status\":0,\"input\":" << json_string(fields[0]) << ",\"inBase\":" << inBase
            << ",\"outBase\":" << outBase << ",\"letterCase\":" << letterCase << ",\"value\":" << json_string(result) << "}";
        return out.str();
    }
    radix_trace_result trace = convert_radix_traced(fields[0], inBase, outBase, letterCase);
    if (trace.status != RADIX_OK) return failure(trace.status, radix_status_message(trace.status));
    std::ostringstream out;
    out << "{\"status\":0,\"input\":" << json_string(trace.input) << ",\"inBase\":" << trace.inBase
        << ",\"outBase\":" << trace.outBase << ",\"letterCase\":" << trace.letterCase
        << ",\"negative\":" << (trace.negative ? "true" : "false")
        << ",\"decimalValue\":" << json_string(trace.decimalValue)
        << ",\"value\":" << json_string(trace.value)
        << ",\"decodeSteps\":[";
    for (size_t i = 0; i < trace.decodeSteps.size(); ++i) {
        const radix_decode_step& ds = trace.decodeSteps[i];
        if (i) out << ',';
        out << "{\"digit\":" << json_string(std::string(1, ds.digit))
            << ",\"digitValue\":" << ds.digitValue
            << ",\"power\":" << ds.power
            << ",\"runningDec\":" << json_string(ds.runningDec) << "}";
    }
    out << "],\"encodeSteps\":[";
    for (size_t i = 0; i < trace.encodeSteps.size(); ++i) {
        const radix_encode_step& es = trace.encodeSteps[i];
        if (i) out << ',';
        out << "{\"dividend\":" << json_string(es.dividend)
            << ",\"base\":" << es.base
            << ",\"quotient\":" << json_string(es.quotient)
            << ",\"remainder\":" << es.remainder
            << ",\"digit\":" << json_string(std::string(1, es.digit)) << "}";
    }
    out << "]}";
    return out.str();
}

static std::string dispatch_big(const std::string& operation, const std::string& expression)
{
    if (operation != "big.solve" && operation != "big.batch") return failure(127, "未知高精度操作");
    big_int_evaluation answer = (operation == "big.batch") ? big_int_evaluate_traced(expression) : big_int_evaluate(expression);
    if (answer.status != 0) {
        std::ostringstream out;
        out << "{\"status\":1,\"error\":" << json_string(answer.error) << ",\"message\":" << json_string(answer.error) << "}";
        return out.str();
    }
    std::string valueStr = big_int_to_string(answer.value);
    if (operation == "big.solve") {
        std::ostringstream out;
        out << "{\"status\":0,\"value\":" << json_string(valueStr) << "}";
        return out.str();
    }
    size_t digitCount = (!valueStr.empty() && valueStr[0] == '-') ? valueStr.size() - 1 : valueStr.size();
    std::ostringstream out;
    out << "{\"status\":0,\"value\":" << json_string(valueStr)
        << ",\"digits\":" << digitCount
        << ",\"negative\":" << (answer.value.negative ? "true" : "false")
        << ",\"totalSteps\":" << answer.totalSteps
        << ",\"steps\":[";
    for (size_t i = 0; i < answer.steps.size(); ++i) {
        const big_int_trace_step& st = answer.steps[i];
        if (i) out << ',';
        out << "{\"step\":" << st.step
            << ",\"op\":" << json_string(st.op)
            << ",\"left\":" << json_string(st.left)
            << ",\"right\":" << json_string(st.right)
            << ",\"result\":" << json_string(st.result)
            << ",\"valueStackSize\":" << st.valueStackSize
            << ",\"opStackSize\":" << st.opStackSize << "}";
    }
    out << "]}";
    return out.str();
}

static std::string dispatch(const std::string& operation, const std::string& args)
{
    if (operation == "info") return dispatch_info();
    if (operation == "big.solve" || operation == "big.batch") return dispatch_big(operation, args);
    if (operation == "auth.reload" || operation == "auth.login" || operation == "auth.register") return dispatch_auth(operation, args);
    if (operation == "e.frame" || operation == "e.batch") return dispatch_e(operation, args);
    if (operation == "pi.leibniz" || operation == "pi.inscribed" || operation == "pi.batch") return dispatch_pi(operation, args);
    if (operation == "eval") return dispatch_eval(args);
    if (operation == "integral.solve" || operation == "integral.slice" || operation == "integral.batch") return dispatch_integral(operation, args);
    if (operation == "derivative.solve" || operation == "derivative.batch") return dispatch_derivative(operation, args);
    if (operation == "zero.solve" || operation == "zero.batch") return dispatch_zero(operation, args);
    if (operation == "extremum.solve" || operation == "extremum.batch") return dispatch_extremum(operation, args);
    if (operation == "linear.solve" || operation == "linear.batch") return dispatch_linear(operation, args);
    if (operation == "quadratic.solve" || operation == "quadratic.batch") return dispatch_quadratic(operation, args);
    if (operation.rfind("matrix.", 0) == 0) return dispatch_matrix(operation, args);
    if (operation == "radix.solve" || operation == "radix.batch") return dispatch_radix(operation, args);
    return failure(127, "未知的原生方法");
}

extern "C" EMSCRIPTEN_KEEPALIVE const char* mv_dispatch(const char* operation, const char* args)
{
    try {
        g_dispatch_response = dispatch(operation ? operation : "", args ? args : "");
    } catch (const std::exception& error) {
        g_dispatch_response = failure(126, std::string("原生核心异常: ") + error.what());
    } catch (...) {
        g_dispatch_response = failure(126, "原生核心发生未知异常");
    }
    return g_dispatch_response.c_str();
}

// 零拷贝线性内存曲线采样通道：一次跨界调用写入 [x0,y0, x1,y1, ...] 到 g_curve_buffer。
extern "C" EMSCRIPTEN_KEEPALIVE const double* mv_curve_buffer_ptr()
{
    return g_curve_buffer;
}

extern "C" EMSCRIPTEN_KEEPALIVE int mv_sample_curve_f64(int familyId, int fnId, double xmin, double xmax, int count)
{
    if (!std::isfinite(xmin) || !std::isfinite(xmax) || count < 2) return 0;
    if (count > MAX_CURVE_SAMPLES) count = MAX_CURVE_SAMPLES;
    double (*func)(double) = nullptr;
    if (familyId == 0) func = integrand_by_id(fnId);
    else if (familyId == 1) func = extremum_function_by_id(fnId);
    else if (familyId == 2) func = zero_function_by_id(fnId);
    if (!func) return 0;
    double step = (xmax - xmin) / static_cast<double>(count - 1);
    for (int i = 0; i < count; ++i) {
        double x = (i == count - 1) ? xmax : (xmin + step * static_cast<double>(i));
        double y = func(x);
        g_curve_buffer[i * 2] = x;
        g_curve_buffer[i * 2 + 1] = std::isfinite(y) ? y : std::numeric_limits<double>::quiet_NaN();
    }
    return count;
}

extern "C" EMSCRIPTEN_KEEPALIVE int mv_sample_quadratic_f64(double a, double b, double c, double xmin, double xmax, int count)
{
    if (!std::isfinite(a) || !std::isfinite(b) || !std::isfinite(c) || !std::isfinite(xmin) || !std::isfinite(xmax) || count < 2) return 0;
    if (count > MAX_CURVE_SAMPLES) count = MAX_CURVE_SAMPLES;
    double step = (xmax - xmin) / static_cast<double>(count - 1);
    for (int i = 0; i < count; ++i) {
        double x = (i == count - 1) ? xmax : (xmin + step * static_cast<double>(i));
        long double lx = static_cast<long double>(x);
        long double ly = static_cast<long double>(a) * lx * lx + static_cast<long double>(b) * lx + static_cast<long double>(c);
        g_curve_buffer[i * 2] = x;
        g_curve_buffer[i * 2 + 1] = (std::isfinite(ly) && std::fabsl(ly) <= static_cast<long double>(std::numeric_limits<double>::max()))
            ? static_cast<double>(ly)
            : std::numeric_limits<double>::quiet_NaN();
    }
    return count;
}
