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
    bool flag1 = false, flag2 =true, flag3 = true;
    for(int i = 0; i < key.length(); i++) {
        if(key[i] >= '0' && key[i] <= '9') {
            flag1 = true;    // 密码中有数字字符  
        }
        if(key[i] >= 'A' && key[i] <= 'Z') {    
            flag2 = false;    // 密码中有大写字母  
        }
        if(key[i] >= 'a' && key[i] <= 'z') {    
            flag3 = false;    // 密码中有小写字母  
        }
    }
    if(flag1 && flag2 && flag3 && key.length() ==12) {
        return true;
    } else {
        return false;    // 密码不符合要求      
    }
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

void write_account_to_file(const string& name, const string& key) {
    const char* path = accounts_file_path();
    FILE* fp = fopen(path, "a");
    if (!fp) {
        cerr << "无法打开文件 " << path << endl;
        return;
    }

    fprintf(fp, "%s %s\n", name.c_str(), key.c_str());
    fclose(fp);
}

bool main_menu() {
    read_accounts_from_file(); // 从文件读取账户信息和class_key

    while (true) {
        cout << "欢迎使用《数学之美》管理系统" << endl;
        cout << "请选择功能:" << endl;
        cout << "1. 登录" << endl; // 登录
        cout << "2. 注册" << endl; // 注册
        cout << "3. 退出" << endl; // 退出
        int choice;
     while (!(cin >> choice)) {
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
            getline(cin, input_name);
            cout << "请输入密码: ";
            getline(cin, input_key);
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
            cout << "请输入class_key: ";
            getline(cin, input_class_key);
            if (input_class_key != class_key) {
                cout << "class_key错误!" << endl;
                break;
            }
            cout << "请输入用户名: ";
            getline(cin, new_name);
            cout << "请输入密码: ";
            getline(cin, new_key);
            if (check_key(new_key)) {
                accounts[account_count].name = new_name;
                accounts[account_count].key = new_key;
                account_count++;
                cout << "注册成功!" << endl;
                write_account_to_file(new_name, new_key);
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
