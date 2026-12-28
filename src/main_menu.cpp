// main_menu.cpp：账号持久化、纯业务接口与交互菜单。
// 文件统一使用 UTF-8 与 LF；读取时兼容旧文件常见的 BOM/CRLF。
#include "main_menu.h"

#include <cctype>
#include <cstdio>
#include <filesystem>
#include <iostream>
#include <limits>
#include <string>
#include <system_error>

using namespace std;

string class_key;
account accounts[MAX_ACCOUNT_COUNT];
int account_count = 0;
static int g_account_file_status = ACCOUNT_FILE_UNAVAILABLE;

const char* accounts_file_path() {
    FILE* fp = fopen("data/accounts.txt", "rb");
    if (fp) {
        fclose(fp);
        return "data/accounts.txt";
    }
    fp = fopen("../data/accounts.txt", "rb");
    if (fp) {
        fclose(fp);
        return "../data/accounts.txt";
    }
    return "data/accounts.txt";
}

bool check_key(const string& key) {
    if (key.length() != 12) {
        return false;
    }
    for (size_t i = 0; i < key.length(); ++i) {
        if (key[i] < '0' || key[i] > '9') {
            return false;
        }
    }
    return true;
}

static bool valid_username(const string& name) {
    if (name.empty()) {
        return false;
    }
    // 长度按 Unicode 码点计数，最多 32 个字符；字节数另设保护上限。
    if (name.size() > 128) {
        return false;
    }
    size_t characters = 0;
    for (size_t i = 0; i < name.size();) {
        unsigned char c = static_cast<unsigned char>(name[i]);
        size_t width = 1;
        if (c < 0x20 || c == 0x7f || c == ' ') {
            return false;
        }
        if (c >= 0x80) {
            if ((c & 0xe0) == 0xc0) width = 2;
            else if ((c & 0xf0) == 0xe0) width = 3;
            else if ((c & 0xf8) == 0xf0) width = 4;
            else return false;
            if (i + width > name.size()) return false;
            for (size_t k = 1; k < width; ++k) {
                if ((static_cast<unsigned char>(name[i + k]) & 0xc0) != 0x80) return false;
            }
            // 常见的 Unicode 空白：不区分具体码点，拒绝可能破坏文本格式的控制字符即可。
            if (width == 2 && c == 0xc2 && i + 1 < name.size()) {
                unsigned char next = static_cast<unsigned char>(name[i + 1]);
                if (next >= 0x80 && next <= 0xa0) return false;
            }
        }
        ++characters;
        if (characters > 32) return false;
        i += width;
    }
    return true;
}

static string strip_cr(string value) {
    if (!value.empty() && value.back() == '\r') {
        value.pop_back();
    }
    return value;
}

static bool read_binary_file(const string& path, string& content) {
    content.clear();
    FILE* fp = fopen(path.c_str(), "rb");
    if (!fp) {
        return false;
    }
    char buffer[4096];
    while (true) {
        size_t got = fread(buffer, 1, sizeof(buffer), fp);
        if (got > 0) content.append(buffer, got);
        if (got < sizeof(buffer)) {
            bool failed = ferror(fp) != 0;
            fclose(fp);
            return !failed;
        }
    }
}

int load_accounts_from_file() {
    class_key.clear();
    account_count = 0;
    const char* path = accounts_file_path();
    string content;
    if (!read_binary_file(path, content)) {
        g_account_file_status = ACCOUNT_FILE_UNAVAILABLE;
        return g_account_file_status;
    }
    // 统一剥掉 CRLF 的 CR；也去掉 UTF-8 BOM。
    if (content.size() >= 3 && static_cast<unsigned char>(content[0]) == 0xef
        && static_cast<unsigned char>(content[1]) == 0xbb && static_cast<unsigned char>(content[2]) == 0xbf) {
        content.erase(0, 3);
    }
    size_t start = 0;
    bool first = true;
    while (start <= content.size()) {
        size_t end = content.find('\n', start);
        if (end == string::npos) end = content.size();
        string line = strip_cr(content.substr(start, end - start));
        start = end + 1;
        if (first) {
            class_key = line;
            first = false;
            if (class_key.empty()) {
                class_key.clear();
                account_count = 0;
                g_account_file_status = ACCOUNT_FILE_CORRUPT;
                return g_account_file_status;
            }
            if (end == content.size()) break;
            continue;
        }
        if (line.empty()) {
            if (end == content.size()) break;
            continue;
        }
        size_t space_pos = line.find(' ');
        if (space_pos == string::npos || space_pos == 0 || space_pos + 1 >= line.size()) {
            class_key.clear();
            account_count = 0;
            g_account_file_status = ACCOUNT_FILE_CORRUPT;
            return g_account_file_status;
        }
        if (account_count < MAX_ACCOUNT_COUNT) {
            accounts[account_count].name = line.substr(0, space_pos);
            accounts[account_count].key = line.substr(space_pos + 1);
            ++account_count;
        }
        if (end == content.size()) break;
    }
    g_account_file_status = ACCOUNT_OK;
    return ACCOUNT_OK;
}

void read_accounts_from_file() {
    int status = load_accounts_from_file();
    if (status != ACCOUNT_OK) {
        cerr << "无法读取有效的账号数据：" << accounts_file_path() << endl;
    }
}

static string canonical_accounts(string content) {
    if (content.size() >= 3 && static_cast<unsigned char>(content[0]) == 0xef
        && static_cast<unsigned char>(content[1]) == 0xbb && static_cast<unsigned char>(content[2]) == 0xbf) {
        content.erase(0, 3);
    }
    string normalized;
    normalized.reserve(content.size() + 1);
    for (size_t i = 0; i < content.size(); ++i) {
        if (content[i] != '\r') normalized.push_back(content[i]);
    }
    if (!normalized.empty() && normalized.back() != '\n') normalized.push_back('\n');
    return normalized;
}

static bool replace_file_atomically(const string& path, const string& content) {
    string temporary_path = path + ".tmp";
    FILE* fp = fopen(temporary_path.c_str(), "wb");
    if (!fp) {
        return false;
    }
    bool ok = content.empty() || fwrite(content.data(), 1, content.size(), fp) == content.size();
    ok = fflush(fp) == 0 && ok;
    int closed = fclose(fp);
    ok = closed == 0 && ok;
    if (!ok) {
        remove(temporary_path.c_str());
        return false;
    }
    error_code error;
    filesystem::rename(filesystem::path(temporary_path), filesystem::path(path), error);
    if (error) {
        error_code ignored;
        filesystem::remove(filesystem::path(temporary_path), ignored);
        return false;
    }
    return true;
}

bool write_account_to_file(const string& name, const string& key) {
    const char* path = accounts_file_path();
    string original;
    if (!read_binary_file(path, original)) {
        return false;
    }
    string next = canonical_accounts(original);
    next += name + " " + key + "\n";
    return replace_file_atomically(path, next);
}

int account_login(const string& name, const string& key) {
    if (g_account_file_status != ACCOUNT_OK) {
        return g_account_file_status;
    }
    for (int i = 0; i < account_count; ++i) {
        if (accounts[i].name == name && accounts[i].key == key) {
            return ACCOUNT_OK;
        }
    }
    return ACCOUNT_BAD_CREDENTIALS;
}

int account_register(const string& input_class_key, const string& name, const string& key) {
    if (g_account_file_status != ACCOUNT_OK || class_key.empty()) {
        return ACCOUNT_FILE_UNAVAILABLE;
    }
    if (account_count >= MAX_ACCOUNT_COUNT) {
        return ACCOUNT_CAPACITY_REACHED;
    }
    if (input_class_key != class_key) {
        return ACCOUNT_INVALID_CLASS_KEY;
    }
    if (!valid_username(name)) {
        return ACCOUNT_INVALID_USERNAME;
    }
    for (int i = 0; i < account_count; ++i) {
        if (accounts[i].name == name) {
            return ACCOUNT_DUPLICATE_USER;
        }
    }
    if (!check_key(key)) {
        return ACCOUNT_INVALID_PASSWORD;
    }
    if (!write_account_to_file(name, key)) {
        return ACCOUNT_WRITE_FAILED;
    }
    accounts[account_count].name = name;
    accounts[account_count].key = key;
    ++account_count;
    return ACCOUNT_OK;
}

const char* account_status_message(int status) {
    switch (status) {
    case ACCOUNT_OK: return "成功";
    case ACCOUNT_FILE_UNAVAILABLE: return "注册失败：账号数据文件不可用。";
    case ACCOUNT_FILE_CORRUPT: return "账号数据文件格式错误。";
    case ACCOUNT_INVALID_CLASS_KEY: return "class_key错误!";
    case ACCOUNT_INVALID_USERNAME: return "输入错误：用户名不能为空、不能超过32个字符且不能包含空格或控制字符!";
    case ACCOUNT_DUPLICATE_USER: return "注册失败：用户名已存在!";
    case ACCOUNT_INVALID_PASSWORD: return "密码不符合要求!";
    case ACCOUNT_CAPACITY_REACHED: return "注册失败：账号数量已达上限(100)!";
    case ACCOUNT_WRITE_FAILED: return "注册失败：账号文件写入失败!";
    case ACCOUNT_BAD_CREDENTIALS: return "用户名或密码错误!";
    default: return "未知错误";
    }
}

bool main_menu() {
    int file_status = load_accounts_from_file();
    if (file_status != ACCOUNT_OK) {
        cerr << account_status_message(file_status) << endl;
    }

    while (true) {
        cout << "欢迎使用 math_viz · 数学谐振实验室" << endl;
        cout << "请选择功能:" << endl;
        cout << "1. 登录" << endl;
        cout << "2. 注册" << endl;
        cout << "3. 退出" << endl;
        int choice;
        while (!(cin >> choice)) {
            if (cin.eof()) {
                return false;
            }
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cerr << "输入无效，请输入一个整数: ";
        }
        cin.ignore(numeric_limits<streamsize>::max(), '\n');

        if (choice == 1) {
            string input_name, input_key;
            cout << "请输入用户名: ";
            if (!getline(cin, input_name)) return false;
            cout << "请输入密码: ";
            if (!getline(cin, input_key)) return false;
            input_name = strip_cr(input_name);
            input_key = strip_cr(input_key);
            int status = account_login(input_name, input_key);
            if (status == ACCOUNT_OK) {
                cout << "登录成功!" << endl;
                return true;
            }
            cout << account_status_message(status) << endl;
        } else if (choice == 2) {
            if (account_count >= MAX_ACCOUNT_COUNT) {
                cout << account_status_message(ACCOUNT_CAPACITY_REACHED) << endl;
                continue;
            }
            if (g_account_file_status != ACCOUNT_OK || class_key.empty()) {
                cout << account_status_message(ACCOUNT_FILE_UNAVAILABLE) << endl;
                continue;
            }
            string input_class_key, new_name, new_key;
            cout << "请输入class_key: ";
            if (!getline(cin, input_class_key)) return false;
            input_class_key = strip_cr(input_class_key);
            if (input_class_key != class_key) {
                cout << account_status_message(ACCOUNT_INVALID_CLASS_KEY) << endl;
                continue;
            }
            cout << "请输入用户名: ";
            if (!getline(cin, new_name)) return false;
            new_name = strip_cr(new_name);
            if (!valid_username(new_name)) {
                cout << account_status_message(ACCOUNT_INVALID_USERNAME) << endl;
                continue;
            }
            bool duplicate = false;
            for (int i = 0; i < account_count; ++i) {
                if (accounts[i].name == new_name) duplicate = true;
            }
            if (duplicate) {
                cout << account_status_message(ACCOUNT_DUPLICATE_USER) << endl;
                continue;
            }
            cout << "请输入密码: ";
            if (!getline(cin, new_key)) return false;
            new_key = strip_cr(new_key);
            if (!check_key(new_key)) {
                cout << account_status_message(ACCOUNT_INVALID_PASSWORD) << endl;
                continue;
            }
            int status = account_register(input_class_key, new_name, new_key);
            cout << (status == ACCOUNT_OK ? "注册成功!" : account_status_message(status)) << endl;
        } else if (choice == 3) {
            return false;
        } else {
            cout << "无效的选择，请重试." << endl;
        }
    }
}
