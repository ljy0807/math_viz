#pragma once
#include <iostream>
#include <limits>

#include "main_menu.h"
#include "pi.h"
#include "matrix.h"
#include "def_int.h"
#include "e.h"
#include "change_base.h"
#include "find_mp.h"
#include "sol_qua_equ.h"
#include "sol_lin_equ.h"
#include "head.h"
#include "bri_intro.h"
#include "diff.h"
#include "find_zerop.h"
#include "high_pre_com.h"

// 显示主菜单并处理一次选择，返回是否继续循环
bool menu();
// 程序入口：登录成功后进入主菜单循环
void displayMenu();
