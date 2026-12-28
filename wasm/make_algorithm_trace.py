"""Generate trace-instrumented build copies of the ORIGINAL codemath_lab sources.

The original project files are never modified. Each generated copy is the same
algorithm with mv_trace::log(...) statements inserted after already-computed
values. The logs go to a separate buffer (mv_last_trace), not stdout, so raw
C++ output parsing and all numerical results remain unchanged.
"""
from pathlib import Path
import sys

src_dir = Path(sys.argv[1])
out_dir = Path(sys.argv[2])
out_dir.mkdir(parents=True, exist_ok=True)

def edit(name, operations):
    text = (src_dir / name).read_text(encoding="utf-8")
    text = '#include "mv_trace.hpp"\n' + text
    for old, new in operations:
        count = text.count(old)
        if count != 1:
            raise SystemExit(f"{name}: expected exactly one match, got {count}: {old[:100]!r}")
        text = text.replace(old, new, 1)
    target = out_dir / name
    target.write_text(text, encoding="utf-8", newline="\n")
    print(f"instrumented {name}: {target.stat().st_size} bytes")

edit("e.cpp", [
    ("        double term = 1.0; // 1/i!\n",
     "        double term = 1.0; // 1/i!\n        mv_trace::log(\"e\", \"INIT\", n, term, e);\n"),
    ("            e += term; // 加上1/i!这一项\n",
     "            e += term; // 加上1/i!这一项\n            mv_trace::log(\"e\", \"LOOP\", i, term, e);\n"),
    ('        cout << "e ≈ " << e << endl;\n',
     '        mv_trace::log("e", "DONE", n, e);\n        cout << "e ≈ " << e << endl;\n'),
])

edit("pi.cpp", [
    ("    double pi_value = 0.0;\n    for (int i = 0; i < terms; i++)\n",
     "    double pi_value = 0.0;\n    int _mv_stride = terms > 96 ? terms / 48 : 1;\n    for (int i = 0; i < terms; i++)\n"),
    ("        pi_value += (i % 2 == 0 ? 1.0 : -1.0) / denominator;\n",
     "        pi_value += (i % 2 == 0 ? 1.0 : -1.0) / denominator;\n        if (i % _mv_stride == 0 || i == terms - 1) mv_trace::log(\"pi-lev\", \"LOOP\", i, denominator, pi_value);\n"),
    ("    pi_value *= 4;\n    cout << \"莱布尼茨公式计算得到的 pi 的近似值为: \" << pi_value << endl;\n",
     "    pi_value *= 4;\n    mv_trace::log(\"pi-lev\", \"DONE\", terms, pi_value);\n    cout << \"莱布尼茨公式计算得到的 pi 的近似值为: \" << pi_value << endl;\n"),
    ("    double angle = M_PI / terms;\n    double sin_value = sin(angle / 2);\n    double pi_value = terms * 2 * sin_value; // 使用正确的公式计算\n",
     "    double angle = M_PI / terms;\n    mv_trace::log(\"pi-circle\", \"ANGLE\", terms, angle);\n    double sin_value = sin(angle / 2);\n    mv_trace::log(\"pi-circle\", \"SINE\", terms, angle, sin_value);\n    double pi_value = terms * 2 * sin_value; // 使用正确的公式计算\n    mv_trace::log(\"pi-circle\", \"DONE\", terms, angle, sin_value, pi_value);\n"),
])

edit("def_int.cpp", [
    ("    double s = 0.0, h = (b - a) / n;\n    for (int i = 0; i < n; i++) {\n",
     "    double s = 0.0, h = (b - a) / n;\n    int _mv_stride = n > 64 ? (int)n / 48 : 1;\n    for (int i = 0; i < n; i++) {\n"),
    ("        s += fx;\n    }\n",
     "        s += fx;\n        if (i % _mv_stride == 0 || i == (int)n - 1) mv_trace::log(\"integral\", \"LOOP\", i, x, fx, s);\n    }\n"),
    ("        double result = s * h;\n        cout << \"结果: \" << result << endl;\n",
     "        double result = s * h;\n        mv_trace::log(\"integral\", \"DONE\", n, h, s, result);\n        cout << \"结果: \" << result << endl;\n"),
])

edit("diff.cpp", [
    ('    cout << "求导结果为: " << (func(x+h) - func(x-h)) / (2*h) << endl;\n',
     '    double _mv_plus = func(x + h);\n    double _mv_minus = func(x - h);\n    double _mv_result = (_mv_plus - _mv_minus) / (2 * h);\n    mv_trace::log("derivative", "EVAL", x, h, _mv_plus, _mv_minus, _mv_result);\n    cout << "求导结果为: " << _mv_result << endl;\n'),
])

edit("find_zerop.cpp", [
    ("        fmid = f(mid);if (fabs(b - a) < tol_x || fabs(fmid) < tol_f)\n",
     "        fmid = f(mid);\n        mv_trace::log(\"root\", \"PROBE\", iter, a, b, mid, fmid, fa, fb);\n        if (fabs(b - a) < tol_x || fabs(fmid) < tol_f)\n"),
    ("            a = mid;\n            fa = fmid;\n        }\n    }\n",
     "            a = mid;\n            fa = fmid;\n        }\n        mv_trace::log(\"root\", \"UPDATE\", iter, a, b, fa, fb);\n    }\n"),
    ("    cout << endl\n         << \"--- 计算结果 ---\" << endl;\n",
     "    mv_trace::log(\"root\", \"DONE\", iter, a, b, mid);\n    cout << endl\n         << \"--- 计算结果 ---\" << endl;\n"),
])

edit("find_mp.cpp", [
    ("        iteration_count++;\n    }\n    x_opt = (left + right) * 0.5;\n",
     "        iteration_count++;\n        mv_trace::log(\"extremum\", \"ITER\", iteration_count, left, right, mid, delta, f_left, f_mid, f_right);\n    }\n    x_opt = (left + right) * 0.5;\n"),
    ("    f_opt = func(x_opt);\n",
     "    f_opt = func(x_opt);\n    mv_trace::log(\"extremum\", \"DONE\", iteration_count, left, right, x_opt, f_opt);\n"),
])

edit("sol_lin_equ.cpp", [
    ("        // 如果最大行不是当前行，则交换两行\n",
     "        mv_trace::log(\"linear\", \"PIVOT\", k, maxRow, A[maxRow][k]);\n        // 如果最大行不是当前行，则交换两行\n"),
    ("        // 使用选中的主元进行消元\n",
     "        if (maxRow != k) mv_trace::log(\"linear\", \"SWAP\", k, maxRow);\n        // 使用选中的主元进行消元\n"),
    ("            b[i] -= factor * b[k];\n",
     "            b[i] -= factor * b[k];\n            mv_trace::log(\"linear\", \"ELIM\", k, i, factor, A[i][k], b[i]);\n"),
    ("    x[n - 1] = b[n - 1] / A[n - 1][n - 1];\n",
     "    x[n - 1] = b[n - 1] / A[n - 1][n - 1];\n    mv_trace::log(\"linear\", \"BACK\", n - 1, x[n - 1]);\n"),
    ("        x[i] = (b[i] - sum) / A[i][i];\n    }\n\n    return true;\n",
     "        x[i] = (b[i] - sum) / A[i][i];\n        mv_trace::log(\"linear\", \"BACK\", i, sum, x[i]);\n    }\n    mv_trace::log(\"linear\", \"DONE\", n);\n\n    return true;\n"),
])

edit("sol_qua_equ.cpp", [
    ("    double den = 2 * a; // 提取分母以减少计算量\n",
     "    double den = 2 * a; // 提取分母以减少计算量\n    mv_trace::log(\"quadratic\", \"DELTA\", a, b, c, delta, den);\n"),
    ("        double x2 = (-b - sqrtRoot) / den;\n",
     "        double x2 = (-b - sqrtRoot) / den;\n        mv_trace::log(\"quadratic\", \"REAL\", delta, den, sqrtRoot, x1, x2);\n"),
    ("        double x = -b / den;\n",
     "        double x = -b / den;\n        mv_trace::log(\"quadratic\", \"EQUAL\", delta, den, x);\n"),
    ("        double imagPart = sqrtRoot / den;\n",
     "        double imagPart = sqrtRoot / den;\n        mv_trace::log(\"quadratic\", \"COMPLEX\", delta, den, sqrtRoot, realPart, imagPart);\n"),
])

edit("matrix.cpp", [
    ("                result[i][j] += matrix1[i][k] * matrix2[k][j];\n",
     "                result[i][j] += matrix1[i][k] * matrix2[k][j];\n                mv_trace::log(\"matrix\", \"MUL\", i, j, k, result[i][j]);\n"),
    ('    cout << "矩阵1和矩阵2相乘的结果为:" << endl;\n',
     '    mv_trace::log("matrix", "DONE", rows1, cols2);\n    cout << "矩阵1和矩阵2相乘的结果为:" << endl;\n'),
    ("            result[i][j] = matrix1[i][j] + matrix2[i][j];\n",
     "            result[i][j] = matrix1[i][j] + matrix2[i][j];\n            mv_trace::log(\"matrix\", \"ADD\", i, j, result[i][j]);\n"),
    ('    cout << "矩阵1和矩阵2相加的结果为:" << endl;\n',
     '    mv_trace::log("matrix", "DONE", rows1, cols1);\n    cout << "矩阵1和矩阵2相加的结果为:" << endl;\n'),
    ("            result[i][j] = matrix1[i][j] - matrix2[i][j];\n",
     "            result[i][j] = matrix1[i][j] - matrix2[i][j];\n            mv_trace::log(\"matrix\", \"SUB\", i, j, result[i][j]);\n"),
    ('    cout << "矩阵1和矩阵2相减的结果为:" << endl;\n',
     '    mv_trace::log("matrix", "DONE", rows1, cols1);\n    cout << "矩阵1和矩阵2相减的结果为:" << endl;\n'),
    ("                        newResult[i][j] += result[i][k] * temp[k][j];\n",
     "                        newResult[i][j] += result[i][k] * temp[k][j];\n                        mv_trace::log(\"matrix\", \"POWER_ACCEPT\", n, i, j, k, newResult[i][j]);\n"),
    ("                    newTemp[i][j] += temp[i][k] * temp[k][j];\n",
     "                    newTemp[i][j] += temp[i][k] * temp[k][j];\n                    mv_trace::log(\"matrix\", \"POWER_SQUARE\", n, i, j, k, newTemp[i][j]);\n"),
    ("        n /= 2;\n",
     "        mv_trace::log(\"matrix\", \"POWER_HALVE\", n / 2);\n        n /= 2;\n"),
    ('    cout << "矩阵的" << original_n << "次方为:" << endl; // 使用原始指数值\n',
     '    mv_trace::log("matrix", "DONE", rows, cols);\n    cout << "矩阵的" << original_n << "次方为:" << endl; // 使用原始指数值\n'),
    ("            result[j][i] = matrix[i][j];\n",
     "            result[j][i] = matrix[i][j];\n            mv_trace::log(\"matrix\", \"TRANSPOSE\", i, j, result[j][i]);\n"),
    ('    cout << "矩阵的转置为:" << endl;\n',
     '    mv_trace::log("matrix", "DONE", cols, rows);\n    cout << "矩阵的转置为:" << endl;\n'),
])

edit("change_base.cpp", [
    ("        decNum = decNum * inBase + d;\n",
     "        decNum = decNum * inBase + d;\n        mv_trace::log(\"base\", \"PARSE\", i, num[i], d, decNum);\n"),
    ("            absDecNum /= outBase;\n",
     "            absDecNum /= outBase;\n            mv_trace::log(\"base\", \"DIV\", absDecNum, r, res);\n"),
    ('    cout << "转换结果：" << res << endl;\n',
     '    mv_trace::log("base", "DONE", inBase, outBase, res);\n    cout << "转换结果：" << res << endl;\n'),
])
