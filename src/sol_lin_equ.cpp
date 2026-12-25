// sol_lin_equ.cpp：列主元高斯消元法求解线性方程组的实现
#include "sol_lin_equ.h"

using namespace std;

bool gaussianElimination(int n, vector<vector<double>>& A, vector<double>& b, vector<double>& x) {
    for (int k = 0; k < n - 1; k++) {
        // 找到主元列中绝对值最大的元素
        int maxRow = k;
        for (int i = k + 1; i < n; i++) {
            if (fabs(A[i][k]) > fabs(A[maxRow][k])) {
                maxRow = i;
            }
        }

        // 如果主元为零，矩阵可能是奇异的，无法求解
        if (fabs(A[maxRow][k]) < 1e-10) {
            cout << "矩阵可能是奇异的，无法求解方程组。" << endl;
            return false;
        }

        // 如果最大行不是当前行，则交换两行
        if (maxRow != k) {
            swap(b[k], b[maxRow]);
            for (int j = k; j < n; j++) {
                swap(A[k][j], A[maxRow][j]);
            }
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

    // 检查最后一列的主元是否为零
    if (fabs(A[n - 1][n - 1]) < 1e-10) {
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
    cin >> n;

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
            cin >> A[i][j];
        }
    }

    cout << "请输入常数项 b (共 " << n << " 个):" << endl;
    for (int i = 0; i < n; i++) {
        cin >> b[i];
    }

    if (!gaussianElimination(n, A, b, x)) {
        return; // 如果矩阵奇异，直接返回
    }

    cout << "\n方程组的解为:" << endl;
    for (int i = 0; i < n; i++) {
        cout << "x" << i + 1 << " = " << fixed << setprecision(4) << x[i] << endl;
    }
}
