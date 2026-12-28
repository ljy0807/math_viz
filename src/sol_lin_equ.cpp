// sol_lin_equ.cpp：按行尺度选主元的高斯消元，核心为纯函数。
#include "sol_lin_equ.h"
#include "e.h"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <string>
#include <utility>

using namespace std;

const char* linear_status_message(int status) {
    switch (status) {
    case LINEAR_OK: return "求解成功";
    case LINEAR_SINGULAR: return "矩阵可能是奇异的，无法求解方程组。";
    case LINEAR_NONFINITE: return "错误: 方程组规模或数值导致非有限中间量。";
    default: return "错误: 方程组阶数或输入维度无效（最多支持32阶有限实数矩阵）。";
    }
}

static vector<double> flatten_augmented(int n, const vector<vector<double>>& M, const vector<double>& rhs) {
    vector<double> flat;
    flat.reserve(static_cast<size_t>(n) * static_cast<size_t>(n + 1));
    for (int i = 0; i < n; ++i) {
        for (int j = 0; j < n; ++j) flat.push_back(M[static_cast<size_t>(i)][static_cast<size_t>(j)]);
        flat.push_back(rhs[static_cast<size_t>(i)]);
    }
    return flat;
}

static line_3d intersect_planes(int i, int j, const plane_3d& p1, const plane_3d& p2) {
    line_3d line;
    line.planeI = i;
    line.planeJ = j;
    // 方向向量 d = n1 × n2
    long double dx = static_cast<long double>(p1.ny) * p2.nz - static_cast<long double>(p1.nz) * p2.ny;
    long double dy = static_cast<long double>(p1.nz) * p2.nx - static_cast<long double>(p1.nx) * p2.nz;
    long double dz = static_cast<long double>(p1.nx) * p2.ny - static_cast<long double>(p1.ny) * p2.nx;
    long double normSq = dx * dx + dy * dy + dz * dz;
    if (normSq <= 1e-24L) {
        return line;
    }
    long double norm = sqrtl(normSq);
    long double d1 = static_cast<long double>(p1.d) / sqrtl(static_cast<long double>(p1.a) * p1.a + static_cast<long double>(p1.b) * p1.b + static_cast<long double>(p1.c) * p1.c);
    long double d2 = static_cast<long double>(p2.d) / sqrtl(static_cast<long double>(p2.a) * p2.a + static_cast<long double>(p2.b) * p2.b + static_cast<long double>(p2.c) * p2.c);
    long double dot = static_cast<long double>(p1.nx) * p2.nx + static_cast<long double>(p1.ny) * p2.ny + static_cast<long double>(p1.nz) * p2.nz;
    long double denom = 1.0L - dot * dot;
    if (fabsl(denom) <= 1e-24L) {
        return line;
    }
    long double c1 = (d1 - d2 * dot) / denom;
    long double c2 = (d2 - d1 * dot) / denom;
    line.valid = true;
    line.px = static_cast<double>(c1 * p1.nx + c2 * p2.nx);
    line.py = static_cast<double>(c1 * p1.ny + c2 * p2.ny);
    line.pz = static_cast<double>(c1 * p1.nz + c2 * p2.nz);
    line.dx = static_cast<double>(dx / norm);
    line.dy = static_cast<double>(dy / norm);
    line.dz = static_cast<double>(dz / norm);
    return line;
}

static int solve_core(int n, vector<vector<double>> A, vector<double> b, vector<double>& x,
                      linear_trace_result* trace, const vector<vector<double>>* origA, const vector<double>* origB) {
    if (n <= 0 || n > MAX_LINEAR_ORDER || static_cast<int>(A.size()) != n || static_cast<int>(b.size()) != n) {
        return LINEAR_INVALID_ARGUMENT;
    }
    for (int i = 0; i < n; ++i) {
        size_t ri = static_cast<size_t>(i);
        if (static_cast<int>(A[ri].size()) != n) return LINEAR_INVALID_ARGUMENT;
        if (!isfinite(b[ri])) return LINEAR_INVALID_ARGUMENT;
        for (int j = 0; j < n; ++j) {
            if (!isfinite(A[ri][static_cast<size_t>(j)])) return LINEAR_INVALID_ARGUMENT;
        }
    }

    // 列尺度平衡（Equilibration）：消除列量级悬殊导致良态上三角矩阵被误判为奇异（修复 P0-3）。
    vector<double> colScale(static_cast<size_t>(n), 0.0);
    for (int j = 0; j < n; ++j) {
        size_t cj = static_cast<size_t>(j);
        for (int i = 0; i < n; ++i) {
            colScale[cj] = max(colScale[cj], fabs(A[static_cast<size_t>(i)][cj]));
        }
        if (!(colScale[cj] > 0.0) || !isfinite(colScale[cj])) {
            return LINEAR_SINGULAR;
        }
    }
    for (int i = 0; i < n; ++i) {
        size_t ri = static_cast<size_t>(i);
        for (int j = 0; j < n; ++j) {
            A[ri][static_cast<size_t>(j)] /= colScale[static_cast<size_t>(j)];
        }
    }

    vector<double> rowScale(static_cast<size_t>(n), 0.0);
    for (int i = 0; i < n; ++i) {
        size_t ri = static_cast<size_t>(i);
        for (int j = 0; j < n; ++j) {
            rowScale[ri] = max(rowScale[ri], fabs(A[ri][static_cast<size_t>(j)]));
        }
    }

    // 单独用原矩阵计算真实行列式（仅 n <= 6 时在 trace 中导出）与展示用的原始消元轨迹。
    const bool recordSteps = trace != nullptr && n <= MAX_LINEAR_TRACE_ORDER;
    vector<vector<double>> dispA = origA ? *origA : A;
    vector<double> dispB = origB ? *origB : b;
    if (recordSteps) {
        linear_elim_step initStep;
        initStep.phase = "init";
        initStep.augMatrix = flatten_augmented(n, dispA, dispB);
        trace->steps.push_back(initStep);
    }

    int swapSign = 1;
    long double detProduct = 1.0L;
    for (int k = 0; k < n; ++k) {
        int pivotRow = -1;
        double bestRatio = 0.0;
        for (int i = k; i < n; ++i) {
            size_t ri = static_cast<size_t>(i);
            if (!(rowScale[ri] > 0.0)) continue;
            double ratio = fabs(A[ri][static_cast<size_t>(k)]) / rowScale[ri];
            if (ratio > bestRatio) {
                bestRatio = ratio;
                pivotRow = i;
            }
        }
        if (pivotRow < 0 || bestRatio <= 1e-12) {
            return LINEAR_SINGULAR;
        }
        size_t rk = static_cast<size_t>(k);
        size_t rp = static_cast<size_t>(pivotRow);
        if (pivotRow != k) {
            swap(A[rk], A[rp]);
            swap(b[rk], b[rp]);
            swap(rowScale[rk], rowScale[rp]);
            if (recordSteps) {
                swap(dispA[rk], dispA[rp]);
                swap(dispB[rk], dispB[rp]);
                linear_elim_step sw;
                sw.phase = "swap";
                sw.pivotCol = k;
                sw.pivotRow = pivotRow;
                sw.targetRow = k;
                sw.augMatrix = flatten_augmented(n, dispA, dispB);
                trace->steps.push_back(sw);
            }
            swapSign = -swapSign;
        }
        if (A[rk][rk] == 0.0) return LINEAR_SINGULAR;
        detProduct *= static_cast<long double>(A[rk][rk]) * static_cast<long double>(colScale[rk]);
        for (int i = k + 1; i < n; ++i) {
            size_t ri = static_cast<size_t>(i);
            double factor = A[ri][rk] / A[rk][rk];
            if (!isfinite(factor)) return LINEAR_NONFINITE;
            A[ri][rk] = 0.0;
            for (int j = k + 1; j < n; ++j) {
                size_t cj = static_cast<size_t>(j);
                A[ri][cj] -= factor * A[rk][cj];
                if (!isfinite(A[ri][cj])) return LINEAR_NONFINITE;
            }
            b[ri] -= factor * b[rk];
            if (!isfinite(b[ri])) return LINEAR_NONFINITE;

            if (recordSteps && dispA[rk][rk] != 0.0) {
                double dispFactor = dispA[ri][rk] / dispA[rk][rk];
                dispA[ri][rk] = 0.0;
                for (int j = k + 1; j < n; ++j) {
                    size_t cj = static_cast<size_t>(j);
                    dispA[ri][cj] -= dispFactor * dispA[rk][cj];
                }
                dispB[ri] -= dispFactor * dispB[rk];
                linear_elim_step el;
                el.phase = "eliminate";
                el.pivotCol = k;
                el.pivotRow = k;
                el.targetRow = i;
                el.factor = dispFactor;
                el.augMatrix = flatten_augmented(n, dispA, dispB);
                trace->steps.push_back(el);
            }
        }
    }

    vector<double> solution(static_cast<size_t>(n), 0.0);
    for (int i = n - 1; i >= 0; --i) {
        size_t ri = static_cast<size_t>(i);
        long double sum = static_cast<long double>(b[ri]);
        for (int j = i + 1; j < n; ++j) {
            size_t cj = static_cast<size_t>(j);
            sum -= static_cast<long double>(A[ri][cj]) * static_cast<long double>(solution[cj]);
        }
        long double value = sum / static_cast<long double>(A[ri][ri]);
        double stored = static_cast<double>(value);
        if (!isfinite(stored)) return LINEAR_NONFINITE;
        solution[ri] = stored;
        if (recordSteps) {
            linear_elim_step bs;
            bs.phase = "backsub";
            bs.pivotCol = i;
            bs.pivotRow = i;
            bs.targetRow = i;
            bs.augMatrix = flatten_augmented(n, dispA, dispB);
            bs.partialX.assign(static_cast<size_t>(n), numeric_limits<double>::quiet_NaN());
            for (int j = i; j < n; ++j) {
                size_t cj = static_cast<size_t>(j);
                bs.partialX[cj] = solution[cj] / colScale[cj];
            }
            trace->steps.push_back(bs);
        }
    }
    for (int j = 0; j < n; ++j) {
        size_t cj = static_cast<size_t>(j);
        solution[cj] /= colScale[cj];
        if (!isfinite(solution[cj])) return LINEAR_NONFINITE;
    }

    x = solution;
    if (trace) {
        trace->n = n;
        trace->x = solution;
        long double detVal = detProduct * static_cast<long double>(swapSign);
        if (isfinite(detVal)) {
            trace->hasDeterminant = true;
            trace->determinant = static_cast<double>(detVal);
        }
        if (origA && origB) {
            long double maxRes = 0.0L;
            long double normA = 0.0L;
            long double normX = 0.0L;
            long double normB = 0.0L;
            for (int i = 0; i < n; ++i) {
                size_t ri = static_cast<size_t>(i);
                long double rowSum = 0.0L;
                long double dot = 0.0L;
                for (int j = 0; j < n; ++j) {
                    size_t cj = static_cast<size_t>(j);
                    rowSum += fabsl(static_cast<long double>((*origA)[ri][cj]));
                    dot += static_cast<long double>((*origA)[ri][cj]) * static_cast<long double>(solution[cj]);
                }
                normA = max(normA, rowSum);
                normB = max(normB, fabsl(static_cast<long double>((*origB)[ri])));
                normX = max(normX, fabsl(static_cast<long double>(solution[ri])));
                maxRes = max(maxRes, fabsl(dot - static_cast<long double>((*origB)[ri])));
            }
            long double denom = normA * normX + normB;
            trace->maxResidual = static_cast<double>(maxRes);
            trace->relativeResidual = denom > 0.0L ? static_cast<double>(maxRes / denom) : 0.0;
            if (n == 3) {
                for (int i = 0; i < 3; ++i) {
                    size_t ri = static_cast<size_t>(i);
                    double pa = (*origA)[ri][0], pb = (*origA)[ri][1], pc = (*origA)[ri][2], pd = (*origB)[ri];
                    long double len = sqrtl(static_cast<long double>(pa) * pa + static_cast<long double>(pb) * pb + static_cast<long double>(pc) * pc);
                    if (len > 0.0L) {
                        plane_3d pl;
                        pl.a = pa; pl.b = pb; pl.c = pc; pl.d = pd;
                        pl.nx = static_cast<double>(pa / len);
                        pl.ny = static_cast<double>(pb / len);
                        pl.nz = static_cast<double>(pc / len);
                        trace->planes.push_back(pl);
                    }
                }
                if (trace->planes.size() == 3) {
                    trace->lines.push_back(intersect_planes(0, 1, trace->planes[0], trace->planes[1]));
                    trace->lines.push_back(intersect_planes(1, 2, trace->planes[1], trace->planes[2]));
                    trace->lines.push_back(intersect_planes(0, 2, trace->planes[0], trace->planes[2]));
                }
            }
        }
        if (recordSteps) {
            linear_elim_step doneStep;
            doneStep.phase = "done";
            doneStep.augMatrix = flatten_augmented(n, dispA, dispB);
            doneStep.partialX = solution;
            trace->steps.push_back(doneStep);
        }
    }
    return LINEAR_OK;
}

int solve_linear_system(int n, vector<vector<double>> A, vector<double> b, vector<double>& x) {
    return solve_core(n, std::move(A), std::move(b), x, nullptr, nullptr, nullptr);
}

linear_trace_result solve_linear_system_traced(int n, const vector<vector<double>>& A, const vector<double>& b) {
    linear_trace_result trace;
    vector<double> solution;
    trace.status = solve_core(n, A, b, solution, &trace, &A, &b);
    return trace;
}

bool gaussianElimination(int n, vector<vector<double>>& A, vector<double>& b, vector<double>& x) {
    int status = solve_linear_system(n, A, b, x);
    if (status != LINEAR_OK) {
        cout << linear_status_message(status) << endl;
        return false;
    }
    return true;
}

void solveLinearSystem() {
    cout << "线性方程组求解" << endl;
    cout << "请输入方程组的未知数个数 n (1 到 " << MAX_LINEAR_ORDER << "): ";
    string token;
    if (!(cin >> token)) return;
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    int n = 0;
    if (!parse_positive_integer(token, n) || n > MAX_LINEAR_ORDER) {
        cout << linear_status_message(LINEAR_INVALID_ARGUMENT) << endl;
        return;
    }
    vector<vector<double>> A(n, vector<double>(n));
    vector<double> b(n);
    cout << "请输入 " << n << " x " << n << " 的系数矩阵 A:" << endl;
    for (int i = 0; i < n; ++i) {
        for (int j = 0; j < n; ++j) {
            if (!(cin >> A[i][j])) {
                if (cin.eof()) return;
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                cout << "输入错误: 系数矩阵元素必须是数字" << endl;
                return;
            }
            if (!isfinite(A[i][j])) {
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                cout << linear_status_message(LINEAR_INVALID_ARGUMENT) << endl;
                return;
            }
        }
    }
    cout << "请输入常数项 b (共 " << n << " 个):" << endl;
    for (int i = 0; i < n; ++i) {
        if (!(cin >> b[i])) {
            if (cin.eof()) return;
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << "输入错误: 常数项必须是数字" << endl;
            return;
        }
        if (!isfinite(b[i])) {
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << linear_status_message(LINEAR_INVALID_ARGUMENT) << endl;
            return;
        }
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    vector<double> x;
    int status = solve_linear_system(n, A, b, x);
    if (status != LINEAR_OK) {
        cout << linear_status_message(status) << endl;
        return;
    }
    ostringstream output;
    output << "\n方程组的解为:" << endl;
    output << fixed << setprecision(4);
    for (int i = 0; i < n; ++i) {
        output << "x" << i + 1 << " = " << x[i] << endl;
    }
    // 仅输出已格式化文本，避免 fixed/setprecision 影响后续模块。
    cout << output.str();
}
