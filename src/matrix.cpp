// matrix.cpp：矩阵乘法、加减、幂、转置的实现
#include "matrix.h"

using namespace std;

// 矩阵元素改用 long long，并在加、减、乘时检查 64 位有符号整数溢出。
static bool checkedAdd(long long x, long long y, long long& out) {
    return !__builtin_add_overflow(x, y, &out);
}

static bool checkedSub(long long x, long long y, long long& out) {
    return !__builtin_sub_overflow(x, y, &out);
}

static bool checkedMul(long long x, long long y, long long& out) {
    return !__builtin_mul_overflow(x, y, &out);
}

void matrix_head() {
    cout << "矩阵运算" << endl;
    cout << "1. 矩阵乘法" << endl;
    cout << "2. 矩阵加法" << endl;
    cout << "3. 矩阵减法" << endl;
    cout << "4. 矩阵幂运算" << endl;
    cout << "5. 矩阵转置" << endl;
    cout << "0. 退出" << endl;
    cout << "请输入您的选择：";
}

void printMatrix(const vector<vector<long long>>& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return;
    }
    for (const auto& row : matrix) {
        for (long long val : row) {
            cout << val << " ";
        }
        cout << endl;
    }
    cout << endl;
}

bool inputMatrix(vector<vector<long long>>& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return false;
    }
    cout << "请输入矩阵元素：" << endl;
    for (auto& row : matrix) {
        for (auto& val : row) {
            if (!(cin >> val)) {
                cout << "输入的不是整数!" << endl;
                cin.clear(); // 清除错误标志
                cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 忽略剩余输入
                return false;
            }
        }
    }
    // 额外检查是否有多余的输入
    if (cin.peek() != '\n') {
        cout << "输入多余的元素!" << endl;
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return false;
    }
    return true;
}

void printMatrix(const vector<vector<int>>& matrix) {
    vector<vector<long long>> converted(matrix.size());
    for (size_t i = 0; i < matrix.size(); i++) {
        converted[i].assign(matrix[i].begin(), matrix[i].end());
    }
    printMatrix(converted);
}

bool inputMatrix(vector<vector<int>>& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return false;
    }
    vector<vector<long long>> temp(matrix.size());
    for (size_t i = 0; i < matrix.size(); i++) {
        temp[i].resize(matrix[i].size());
    }
    if (!inputMatrix(temp)) {
        return false;
    }
    for (size_t i = 0; i < matrix.size(); i++) {
        for (size_t j = 0; j < matrix[i].size(); j++) {
            if (temp[i][j] < numeric_limits<int>::min() || temp[i][j] > numeric_limits<int>::max()) {
                cout << "输入的数字超出 int 范围!" << endl;
                return false;
            }
            matrix[i][j] = static_cast<int>(temp[i][j]);
        }
    }
    return true;
}

void mul() {
    cout << "矩阵乘法" << endl;
    int rows1, cols1, rows2, cols2;
    cout << "请输入矩阵1的行数和列数:" << endl;
    if (!(cin >> rows1 >> cols1) || rows1 <= 0 || cols1 <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    cout << "请输入矩阵2的行数和列数:" << endl;
    if (!(cin >> rows2 >> cols2) || rows2 <= 0 || cols2 <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    if (cols1 != rows2) {
        cout << "不能相乘,矩阵1的列数必须等于矩阵2的行数!" << endl;
        return;
    }

    vector<vector<long long>> matrix1(rows1, vector<long long>(cols1));
    if (!inputMatrix(matrix1)) {
        return;
    }

    vector<vector<long long>> matrix2(rows2, vector<long long>(cols2));
    if (!inputMatrix(matrix2)) {
        return;
    }

    vector<vector<long long>> result(rows1, vector<long long>(cols2, 0));

    for (int i = 0; i < rows1; i++) {
        for (int j = 0; j < cols2; j++) {
            long long sum = 0;
            for (int k = 0; k < cols1; k++) {
                long long product = 0;
                if (!checkedMul(matrix1[i][k], matrix2[k][j], product) || !checkedAdd(sum, product, sum)) {
                    cout << "错误: 矩阵乘法结果超出 64 位整数范围！" << endl;
                    return;
                }
            }
            result[i][j] = sum;
        }
    }

    cout << "矩阵1和矩阵2相乘的结果为:" << endl;
    printMatrix(result);
}

void add() {
    cout << "矩阵加法" << endl;
    int rows1, cols1, rows2, cols2;
    cout << "请输入矩阵1的行数和列数:" << endl;
    if (!(cin >> rows1 >> cols1) || rows1 <= 0 || cols1 <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    cout << "请输入矩阵2的行数和列数:" << endl;
    if (!(cin >> rows2 >> cols2) || rows2 <= 0 || cols2 <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    if (rows1 != rows2 || cols1 != cols2) {
        cout << "不能相加,矩阵1和矩阵2的行数和列数必须相同!" << endl;
        return;
    }

    vector<vector<long long>> matrix1(rows1, vector<long long>(cols1));
    if (!inputMatrix(matrix1)) {
        return;
    }

    vector<vector<long long>> matrix2(rows2, vector<long long>(cols2));
    if (!inputMatrix(matrix2)) {
        return;
    }

    vector<vector<long long>> result(rows1, vector<long long>(cols1));
    for (int i = 0; i < rows1; i++) {
        for (int j = 0; j < cols1; j++) {
            if (!checkedAdd(matrix1[i][j], matrix2[i][j], result[i][j])) {
                cout << "错误: 矩阵加法结果超出 64 位整数范围！" << endl;
                return;
            }
        }
    }

    cout << "矩阵1和矩阵2相加的结果为:" << endl;
    printMatrix(result);
}

void sub() {
    cout << "矩阵减法" << endl;
    int rows1, cols1, rows2, cols2;
    cout << "请输入矩阵1的行数和列数:" << endl;
    if (!(cin >> rows1 >> cols1) || rows1 <= 0 || cols1 <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    vector<vector<long long>> matrix1(rows1, vector<long long>(cols1));
    if (!inputMatrix(matrix1)) {
        return;
    }

    cout << "请输入矩阵2的行数和列数:" << endl;
    if (!(cin >> rows2 >> cols2) || rows2 <= 0 || cols2 <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    if (rows1 != rows2 || cols1 != cols2) {
        cout << "不能相减,矩阵1和矩阵2的行数和列数必须相同!" << endl;
        return;
    }

    vector<vector<long long>> matrix2(rows2, vector<long long>(cols2));
    if (!inputMatrix(matrix2)) {
        return;
    }

    vector<vector<long long>> result(rows1, vector<long long>(cols1));
    for (int i = 0; i < rows1; i++) {
        for (int j = 0; j < cols1; j++) {
            if (!checkedSub(matrix1[i][j], matrix2[i][j], result[i][j])) {
                cout << "错误: 矩阵减法结果超出 64 位整数范围！" << endl;
                return;
            }
        }
    }

    cout << "矩阵1和矩阵2相减的结果为:" << endl;
    printMatrix(result);
}

void power() {
    cout << "矩阵幂运算" << endl;
    int rows, cols, n, original_n;
    cout << "请输入矩阵的行数和列数:" << endl;
    if (!(cin >> rows >> cols) || rows <= 0 || cols <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    if (rows != cols) {
        cout << "只能对方阵进行幂运算!" << endl;
        return;
    }

    cout << "请输入矩阵的指数:" << endl;
    if (!(cin >> n) || n < 0) {
        cout << "矩阵的指数必须为非负数!" << endl;
        return;
    }

    original_n = n; // 保存原始指数值

    vector<vector<long long>> matrix(rows, vector<long long>(cols));
    if (!inputMatrix(matrix)) {
        return;
    }

    vector<vector<long long>> result(rows, vector<long long>(cols, 0));
    vector<vector<long long>> temp(rows, vector<long long>(cols));

    for (int i = 0; i < rows; i++) {
        for (int j = 0; j < cols; j++) {
            result[i][j] = (i == j) ? 1 : 0; // 初始化为单位矩阵
            temp[i][j] = matrix[i][j];
        }
    }

    if (n == 0) {
        cout << "矩阵的" << original_n << "次方为:" << endl;
        printMatrix(result);
        return;
    }

    while (n > 0) {
        if (n % 2 == 1) {
            vector<vector<long long>> newResult(rows, vector<long long>(cols, 0));
            for (int i = 0; i < rows; i++) {
                for (int j = 0; j < cols; j++) {
                    long long sum = 0;
                    for (int k = 0; k < cols; k++) {
                        long long product = 0;
                        if (!checkedMul(result[i][k], temp[k][j], product) || !checkedAdd(sum, product, sum)) {
                            cout << "错误: 矩阵幂运算结果超出 64 位整数范围！" << endl;
                            return;
                        }
                    }
                    newResult[i][j] = sum;
                }
            }
            result = move(newResult);
        }

        if (n > 1) {
            vector<vector<long long>> newTemp(rows, vector<long long>(cols, 0));
            for (int i = 0; i < rows; i++) {
                for (int j = 0; j < cols; j++) {
                    long long sum = 0;
                    for (int k = 0; k < cols; k++) {
                        long long product = 0;
                        if (!checkedMul(temp[i][k], temp[k][j], product) || !checkedAdd(sum, product, sum)) {
                            cout << "错误: 矩阵幂运算结果超出 64 位整数范围！" << endl;
                            return;
                        }
                    }
                    newTemp[i][j] = sum;
                }
            }
            temp = move(newTemp);
        }

        n /= 2;
    }

    cout << "矩阵的" << original_n << "次方为:" << endl; // 使用原始指数值
    printMatrix(result);
}

void transpose() {
    cout << "矩阵转置" << endl;
    int rows, cols;
    cout << "请输入矩阵的行数和列数:" << endl;
    if (!(cin >> rows >> cols) || rows <= 0 || cols <= 0) {
        cout << "矩阵的行数和列数必须为正数!" << endl;
        return;
    }

    vector<vector<long long>> matrix(rows, vector<long long>(cols));
    if (!inputMatrix(matrix)) {
        return;
    }

    vector<vector<long long>> result(cols, vector<long long>(rows));
    for (int i = 0; i < rows; i++) {
        for (int j = 0; j < cols; j++) {
            result[j][i] = matrix[i][j];
        }
    }

    cout << "矩阵的转置为:" << endl;
    printMatrix(result);
}
