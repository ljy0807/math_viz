// matrix.cpp：矩阵乘法、加减、幂、转置的实现
#include "matrix.h"

using namespace std;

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

void printMatrix(const vector<vector<int>>& matrix) {
    if (matrix.empty()) {
        cout << "无效的矩阵!" << endl;
        return;
    }
    for (const auto& row : matrix) {
        for (int val : row) {
            cout << val << " ";
        }
        cout << endl;
    }
    cout << endl;
}

bool inputMatrix(vector<vector<int>>& matrix) {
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

    vector<vector<int>> matrix1(rows1, vector<int>(cols1));
    if (!inputMatrix(matrix1)) {
        return;
    }

    vector<vector<int>> matrix2(rows2, vector<int>(cols2));
    if (!inputMatrix(matrix2)) {
        return;
    }

    vector<vector<int>> result(rows1, vector<int>(cols2, 0));

    for (int i = 0; i < rows1; i++) {
        for (int j = 0; j < cols2; j++) {
            for (int k = 0; k < cols1; k++) {
                result[i][j] += matrix1[i][k] * matrix2[k][j];
            }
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

    vector<vector<int>> matrix1(rows1, vector<int>(cols1));
    if (!inputMatrix(matrix1)) {
        return;
    }

    vector<vector<int>> matrix2(rows2, vector<int>(cols2));
    if (!inputMatrix(matrix2)) {
        return;
    }

    vector<vector<int>> result(rows1, vector<int>(cols1));
    for (int i = 0; i < rows1; i++) {
        for (int j = 0; j < cols1; j++) {
            result[i][j] = matrix1[i][j] + matrix2[i][j];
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

    vector<vector<int>> matrix1(rows1, vector<int>(cols1));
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

    vector<vector<int>> matrix2(rows2, vector<int>(cols2));
    if (!inputMatrix(matrix2)) {
        return;
    }

    vector<vector<int>> result(rows1, vector<int>(cols1));
    for (int i = 0; i < rows1; i++) {
        for (int j = 0; j < cols1; j++) {
            result[i][j] = matrix1[i][j] - matrix2[i][j];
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

    vector<vector<int>> matrix(rows, vector<int>(cols));
    if (!inputMatrix(matrix)) {
        return;
    }

    vector<vector<int>> result(rows, vector<int>(cols, 0));
    vector<vector<int>> temp(rows, vector<int>(cols));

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
            vector<vector<int>> newResult(rows, vector<int>(cols, 0));
            for (int i = 0; i < rows; i++) {
                for (int j = 0; j < cols; j++) {
                    for (int k = 0; k < cols; k++) {
                        newResult[i][j] += result[i][k] * temp[k][j];
                    }
                }
            }
            result = move(newResult);
        }

        vector<vector<int>> newTemp(rows, vector<int>(cols, 0));
        for (int i = 0; i < rows; i++) {
            for (int j = 0; j < cols; j++) {
                for (int k = 0; k < cols; k++) {
                    newTemp[i][j] += temp[i][k] * temp[k][j];
                }
            }
        }
        temp = move(newTemp);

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

    vector<vector<int>> matrix(rows, vector<int>(cols));
    if (!inputMatrix(matrix)) {
        return;
    }

    vector<vector<int>> result(cols, vector<int>(rows));
    for (int i = 0; i < rows; i++) {
        for (int j = 0; j < cols; j++) {
            result[j][i] = matrix[i][j];
        }
    }

    cout << "矩阵的转置为:" << endl;
    printMatrix(result);
}
