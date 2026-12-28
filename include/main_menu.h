#pragma once
#include <string>

// 账号信息（课程项目使用的纯数据记录）。
struct account {
    std::string name;
    std::string key;
};

// 账号操作结果码。界面只依据这些状态展示文案，不解析 C++ 的标准输出。
enum account_status {
    ACCOUNT_OK = 0,
    ACCOUNT_FILE_UNAVAILABLE = 1,
    ACCOUNT_FILE_CORRUPT = 2,
    ACCOUNT_INVALID_CLASS_KEY = 3,
    ACCOUNT_INVALID_USERNAME = 4,
    ACCOUNT_DUPLICATE_USER = 5,
    ACCOUNT_INVALID_PASSWORD = 6,
    ACCOUNT_CAPACITY_REACHED = 7,
    ACCOUNT_WRITE_FAILED = 8,
    ACCOUNT_BAD_CREDENTIALS = 9
};

constexpr int MAX_ACCOUNT_COUNT = 100;

extern std::string class_key;          // 班级口令，从 accounts.txt 第一行读入
extern account accounts[MAX_ACCOUNT_COUNT];
extern int account_count;

// 校验密码：恰好 12 位 ASCII 数字。
bool check_key(const std::string& key);
// 重新从磁盘读取账号；返回 ACCOUNT_OK 或错误码，不读写标准输出。
int load_accounts_from_file();
// 兼容旧调用：读取并在失败时向 stderr 说明。
void read_accounts_from_file();
// 以完整校验、临时文件替换的方式追加一条记录；不修改内存账号表。
bool write_account_to_file(const std::string& name, const std::string& key);
// 纯接口：在已加载的账号上执行登录，不读写标准输出。
int account_login(const std::string& name, const std::string& key);
// 纯接口：校验、持久化并更新内存账号表，不读写标准输出。
int account_register(const std::string& input_class_key, const std::string& name, const std::string& key);
// 把状态码转为 CLI 使用的中文说明。
const char* account_status_message(int status);
// 命令行登录/注册界面。
bool main_menu();
