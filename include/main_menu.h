#pragma once
#include <bits/stdc++.h>

// 账号信息
struct account {
    std::string name;
    std::string key;
};

extern std::string class_key;   // 班级口令，从 accounts.txt 第一行读入
extern account accounts[100];   // 账号数组
extern int account_count;       // 已读入的账号数量

// 校验密码是否符合要求（长度 12，含数字，不含大写/小写字母）
bool check_key(std::string key);
// 从 accounts.txt 读取班级口令和账号信息
void read_accounts_from_file();
// 把新注册的账号追加写入 accounts.txt，写入成功返回 true
bool write_account_to_file(const std::string& name, const std::string& key);
// 登录/注册界面，返回是否登录成功并进入主菜单
bool main_menu();
