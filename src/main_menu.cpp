// main_menu.cpp：全局变量定义与登录/注册功能实现
#include "main_menu.h"

using namespace std;

string class_key; // 定义class_key变量

account accounts[100]; // 定义 accounts 数组
int account_count = 0; // 定义账户数量计数器

// 返回运行期账号文件的相对路径（规范数据文件是项目根目录下的 data/accounts.txt）。
// 从项目根目录运行（如 .\build\math_viz.exe）时用 "data/accounts.txt"；
// 从 build 目录运行（如 cd build 后 .\math_viz.exe）时用 "../data/accounts.txt"。
// 两种方式读写的是同一个文件，重新构建不会覆盖已注册的账号。
const char* accounts_file_path() {
    FILE* fp = fopen("data/accounts.txt", "r");
    if (fp) {
        fclose(fp);
        return "data/accounts.txt";
    }
    fp = fopen("../data/accounts.txt", "r");
    if (fp) {
        fclose(fp);
        return "../data/accounts.txt";
    }
    return "data/accounts.txt";
}

bool check_key(string key) {
    // 密码必须恰好为 12 位数字（与 README 中的规则一致）
    if (key.length() != 12) {
        return false;
    }
    for (size_t i = 0; i < key.length(); i++) {
        if (key[i] < '0' || key[i] > '9') {
            return false;
        }
    }
    return true;
}

// 用户名不能为空、不能包含空白字符，否则会破坏 accounts.txt 按空格分列的格式
static bool valid_username(const string& name) {
    if (name.empty() || name.length() > 32) {
        return false;
    }
    for (size_t i = 0; i < name.length(); i++) {
        if (isspace(static_cast<unsigned char>(name[i])) || name[i] == ' ') {
            return false;
        }
    }
    return true;
}

void read_accounts_from_file() {
    const char* path = accounts_file_path();
    FILE* fp = fopen(path, "r");
    if (!fp) {
        cerr << "无法打开文件 " << path << endl;
        return;
    }

    char buffer[256];
    // 读取class_key
    if (fgets(buffer, sizeof(buffer), fp)) {
        buffer[strcspn(buffer, "\n")] = 0; // 移除换行符
        class_key = buffer;
    }

    account_count = 0;
    while (fgets(buffer, sizeof(buffer), fp) && account_count < 100) {
        buffer[strcspn(buffer, "\n")] = 0; // 移除换行符
        string line = buffer;
        size_t space_pos = line.find(' ');
        if (space_pos != string::npos) {
            accounts[account_count].name = line.substr(0, space_pos);
            accounts[account_count].key = line.substr(space_pos + 1);
            account_count++;
        } else {
            cerr << "文件格式错误: " << line << endl;
        }
    }

    fclose(fp);
}

bool write_account_to_file(const string& name, const string& key) {
    const char* path = accounts_file_path();
    // 先用只读方式确认账号文件存在，避免在目录/文件缺失时生成缺少班级口令首行的文件
    FILE* check = fopen(path, "r");
    if (!check) {
        cerr << "无法打开文件 " << path << endl;
        return false;
    }
    fclose(check);

    FILE* fp = fopen(path, "a");
    if (!fp) {
        cerr << "无法打开文件 " << path << endl;
        return false;
    }

    int written = fprintf(fp, "%s %s\n", name.c_str(), key.c_str());
    int closed = fclose(fp);
    return written > 0 && closed == 0;
}

bool main_menu() {
    read_accounts_from_file(); // 从文件读取账户信息和class_key

    while (true) {
        cout << "欢迎使用math_Viz" << endl;
        cout << "请选择功能:" << endl;
        cout << "1. 登录" << endl; // 登录
        cout << "2. 注册" << endl; // 注册
        cout << "3. 退出" << endl; // 退出
        int choice;
     while (!(cin >> choice)) {
    if (cin.eof()) {
        return false; // 输入已结束，退出程序
    }
    cin.clear(); // 清除错误标志位
    cin.ignore(numeric_limits<streamsize>::max(), '\n'); 
    cerr << "输入无效，请输入一个整数: ";
}
cin.ignore(numeric_limits<streamsize>::max(), '\n');

        string new_name, new_key;
        string input_name, input_key, input_class_key;
        bool found = false; // 将 found 变量的声明移到 switch 语句之前

        switch (choice) {
        case 1:
            // 登录
            cout << "请输入用户名: ";
            if (!getline(cin, input_name)) {
                return false;
            }
            cout << "请输入密码: ";
            if (!getline(cin, input_key)) {
                return false;
            }
            found = false;
            for(int i = 0; i < account_count; i++) {
                if(accounts[i].name == input_name && accounts[i].key == input_key) {
                    cout << "登录成功!" << endl;
                    found = true;
                }
            }
            if (!found) {
                cout << "用户名或密码错误!" << endl; 
                break;
            }
           else {
                return true;
            }
        case 2:
            // 注册
            if (account_count >= 100) {
                cout << "注册失败：账号数量已达上限(100)!" << endl;
                break;
            }
            if (class_key.empty()) {
                cout << "注册失败：账号数据文件不可用。" << endl;
                break;
            }
            cout << "请输入class_key: ";
            if (!getline(cin, input_class_key)) {
                return false;
            }
            if (input_class_key != class_key) {
                cout << "class_key错误!" << endl;
                break;
            }
            cout << "请输入用户名: ";
            if (!getline(cin, new_name)) {
                return false;
            }
            if (!valid_username(new_name)) {
                cout << "输入错误：用户名不能为空、不能超过32个字符且不能包含空格!" << endl;
                break;
            }
            for (int i = 0; i < account_count; i++) {
                if (accounts[i].name == new_name) {
                    found = true;
                    break;
                }
            }
            if (found) {
                cout << "注册失败：用户名已存在!" << endl;
                break;
            }
            cout << "请输入密码: ";
            if (!getline(cin, new_key)) {
                return false;
            }
            if (check_key(new_key)) {
                if (!write_account_to_file(new_name, new_key)) {
                    cout << "注册失败：账号文件写入失败!" << endl;
                    break;
                }
                accounts[account_count].name = new_name;
                accounts[account_count].key = new_key;
                account_count++;
                cout << "注册成功!" << endl;
            } else {
                cout << "密码不符合要求!" << endl;
            }
            break;
        case 3:
            // 退出
            return false;
        default:
            cout << "无效的选择，请重试." << endl;
            break;
        }
    }
}
