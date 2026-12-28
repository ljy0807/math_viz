// sol_lin_equ.cpp：列主元高斯消元法求解线性方程组的实现
#include "sol_lin_equ.h"

using namespace std;

bool gaussianElimination(int n, vector<vector<double>>& A, vector<double>& b, vector<double>& x) {
    // 记录每一行的尺度（该行最大绝对值），用相对判据判断主元是否可忽略，
    // 避免像 diag(1e-12, 1e-12) 这种整体很小的良态方程组被误判为奇异。
    vector<double> rowScale(n, 0.0);
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n; j++) {
            rowScale[i] = max(rowScale[i], fabs(A[i][j]));
        }
    }

    for (int k = 0; k < n - 1; k++) {
        // 找到主元列中绝对值最大的元素
        int maxRow = k;
        for (int i = k + 1; i < n; i++) {
            if (fabs(A[i][k]) > fabs(A[maxRow][k])) {
                maxRow = i;
            }
        }

        // 如果主元相对于所在行的尺度可以忽略，矩阵可能是奇异的，无法求解
        if (rowScale[maxRow] == 0.0 || fabs(A[maxRow][k]) <= 1e-12 * rowScale[maxRow]) {
            cout << "矩阵可能是奇异的，无法求解方程组。" << endl;
            return false;
        }

        // 如果最大行不是当前行，则交换两行
        if (maxRow != k) {
            swap(b[k], b[maxRow]);
            for (int j = k; j < n; j++) {
                swap(A[k][j], A[maxRow][j]);
            }
            swap(rowScale[k], rowScale[maxRow]);
        }

        // 使用选中的主元进行消元
        for (int i = k + 1; i < n; i++) {
            double factor = A[i][k] / A[k][k];
            for (int j = k; j < n; j++) {
                A[i][j] -= factor * A[k][j];
            }
            b[i] -= factor * b[k];
        }
    }

    // 检查最后一列的主元是否相对于行尺度可忽略
    if (rowScale[n - 1] == 0.0 || fabs(A[n - 1][n - 1]) <= 1e-12 * rowScale[n - 1]) {
        cout << "矩阵可能是奇异的，无法求解方程组。" << endl;
        return false;
    }

    // 回代求解
    x[n - 1] = b[n - 1] / A[n - 1][n - 1];
    for (int i = n - 2; i >= 0; i--) {
        double sum = 0.0;
        for (int j = i + 1; j < n; j++) {
            sum += A[i][j] * x[j];
        }
        x[i] = (b[i] - sum) / A[i][i];
    }

    return true;
}

void solveLinearSystem() {
    cout << "线性方程组求解" << endl;
    int n;

    cout << "请输入方程组的未知数个数 n (n > 0): ";
    if (!(cin >> n)) {
        if (cin.eof()) {
            return;
        }
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        cout << "输入错误: n 必须是正整数" << endl;
        return;
    }

    if (n <= 0) {
        cout << "输入错误: n 必须大于 0" << endl;
        return;
    }

    vector<vector<double>> A(n, vector<double>(n));
    vector<double> b(n);
    vector<double> x(n);

    cout << "请输入 " << n << " x " << n << " 的系数矩阵 A:" << endl;
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n; j++) {
            if (!(cin >> A[i][j])) {
                if (cin.eof()) {
                    return;
                }
                cin.clear();
                cin.ignore(numeric_limits<streamsize>::max(), '\n');
                cout << "输入错误: 系数矩阵元素必须是数字" << endl;
                return;
            }
        }
    }

    cout << "请输入常数项 b (共 " << n << " 个):" << endl;
    for (int i = 0; i < n; i++) {
        if (!(cin >> b[i])) {
            if (cin.eof()) {
                return;
            }
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << "输入错误: 常数项必须是数字" << endl;
            return;
        }
    }

    if (!gaussianElimination(n, A, b, x)) {
        return; // 如果矩阵奇异，直接返回
    }

    cout << "\n方程组的解为:" << endl;
    for (int i = 0; i < n; i++) {
        cout << "x" << i + 1 << " = " << fixed << setprecision(4) << x[i] << endl;
    }
}
