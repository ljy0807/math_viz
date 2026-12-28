# codemath_lad

大一上学期课程设计，C++17 命令行程序。项目按“头文件放声明、源文件放实现”的方式组织，使用 CMake 构建、Git 管理版本，并托管到 Gitee。

## Web 可视化界面

仓库根目录新增了可离线运行的可视化网页：[index.html](index.html)。直接用 Edge / Chrome 打开即可，不需要服务器或联网依赖。

- 登录 / 注册 → 五主题主菜单 → 主题副菜单 → 实验台（算法副菜单 + 宽幅参数主控台）。
- 11 个实验：π 割圆术 / Leibniz、e 阶乘级数、定积分、求导、零点、极值、线性方程组、一元二次方程、矩阵运算、进制转换、高精度计算。
- 每个实验都有 ALGORITHM LENS 算法透视动画，以及 PROCESS MONITOR 原 C++ 过程监控：手动“上一步 / 重置 / 下一步”，显示原函数语句与变量值；左侧实验动画独立自动联播。
- 登录、注册与求解均由项目原始 C++ 编译到 WebAssembly 的代码执行；页面展示的 `data/accounts.example.txt` 是示例假数据，真实 `data/accounts.txt` 未嵌入仓库或页面。
- `WEB_README.md` 是可视化详细说明；`wasm/` 含构建脚本与胶水；`preview*.png/jpg` 是实测预览；`backup/` 是修改前的历史备份。

如需在 Gitee Pages 展示，可在仓库设置中启用 Pages（分支 main，部署目录为仓库根目录），入口即根目录 index.html。示例登录账号见表单内置提示。


代码使用面向过程的写法：只使用基本数据类型、数组 / `vector`、普通 `struct` 数据记录、函数和标准库容器；不定义用户类，不使用封装、继承、多态、成员函数或运算符重载。

## 目录结构

```text
math_Viz/
├── CMakeLists.txt              # 构建脚本：C++17、自动扫描 src/、生成 math_viz.exe
├── README.md
├── .gitignore                  # 不提交 build/、*.exe、*.o、.vscode/ 和真实账号
├── data/
│   ├── accounts.example.txt    # 可提交的假数据模板
│   └── accounts.txt            # 真正运行用的数据，含明文密码，只留在本机
├── include/                    # 头文件：只写函数声明、常量和简单类型
│   ├── main_menu.h             # 账号结构与登录 / 注册接口
│   ├── menu.h                  # 主菜单接口
│   ├── high_pre_com.h          # 高精度整数的纯数据结构和普通函数声明
│   └── ...                     # 各数学模块的头文件
├── src/                        # 源文件：函数实现，与 include/ 中的模块一一对应
│   ├── main.cpp                # 程序入口
│   ├── main_menu.cpp           # 账号数据读写、登录、注册
│   ├── menu.cpp                # 主菜单分发
│   ├── high_pre_com.cpp        # 高精度四则运算与表达式求值
│   └── ...
├── .vscode/                    # 本机 VS Code 任务和调试配置（已被 Git 忽略）
├── build/                      # CMake 生成，切勿手改，不提交
└── output/                     # 以前直接编译留下的旧产物，不提交、不参与构建
```

新增数学功能时：在 `include/` 写声明，在 `src/` 写实现；CMake 会自动把新的 `.cpp` 加入构建，不需要改 `CMakeLists.txt`。

## 本机工具

| 工具 | 本机已验证的版本 / 位置 |
| --- | --- |
| CMake | 4.5.1，`cmake` 已在 PATH |
| g++ | TDM-GCC 9.2.0，`g++` 已在 PATH |
| Git | 2.56.0，`git` 已在 PATH |
| VS Code | 位于 `D:\Microsoft VS Code`，扩展商店安装 C/C++ 即可 |

CMake 默认可能选择 Visual Studio 的 MSVC，而本项目源码使用了 MinGW 头文件，所以命令里要写 `-G "MinGW Makefiles"` 使用 `g++`。不需要安装 Ninja，也不需要设置额外环境变量。

## 命令行构建和运行（PowerShell）

在 VS Code 中打开 `math_Viz` 文件夹，然后打开终端（`Ctrl + \``），确认当前目录是项目根目录：

```powershell
cd C:\Users\admin\Desktop\math_Viz

# 1. 配置：第一次生成 build/，必须指定 MinGW Makefiles
cmake -S . -B build -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Debug

# 2. 编译：生成 build\math_viz.exe
cmake --build build --parallel

# 3. 运行：推荐留在项目根目录启动
.\build\math_viz.exe
```

- 以后重新编译只需执行 `cmake --build build --parallel`；修改 `CMakeLists.txt` 后重新执行一遍配置命令即可。
- 不再使用以前直接 `g++` 头文件或逐个编译 `.cpp` 的旧命令；统一通过 CMake 构建。
- 若 `build/` 是以前用其他生成器（例如 Ninja 或 Visual Studio）建立的，先删除 `build/` 中自己确认无需保留的生成文件，再按上面命令重新配置。CMake 的生成目录和编译产物都可以重新生成。
- 若从 `build` 目录启动，先 `cd build` 再 `.\math_viz.exe` 也可以；程序会自动找到上一级目录的 `data\accounts.txt`。

## VS Code 配置、构建、运行

`.vscode/` 已配置好，仅对本机生效、不会上传：

1. 用 VS Code 打开 `math_Viz`（不是桌面上另一个 `MathViz` 文件夹）。
2. 打开任务面板：`Ctrl + Shift + B`。默认任务 **CMake: 构建** 会先执行 **CMake: 配置 (MinGW Debug)**，再编译，输出 `build\math_viz.exe`。
3. 运行方式一：按 `F5`，选择 **运行 math_viz (MinGW g++)**，会先自动构建，再用 TDM-GCC 自带的 `gdb64.exe` 启动并弹出控制台。
4. 运行方式二：`终端 → 运行任务 → CMake: 运行 math_viz`，在 VS Code 终端中运行。
5. 运行方式三：直接使用上面的命令行 `.\build\math_viz.exe`。

`tasks.json`、`launch.json`、`settings.json`、`c_cpp_properties.json` 里的编译器、调试器和构建命令已按本机路径配置。如果换了电脑或安装位置，只需修改这些本机配置里的路径。

## accounts.txt：位置、格式和备份

账号文件统一放在 **`data/accounts.txt`**，它是唯一真正的运行期数据文件：

```text
MATH2026
student01 202620262026
```

- 第一行是班级口令（`class_key`），之后每行是“用户名 密码”，中间用一个空格分开。
- 新注册的密码需满足原程序规则：**恰好 12 位数字**；示例账号 `student01`，密码 `202620262026`，班级口令 `MATH2026`。以上均为假数据，只用于演示。
- 程序按运行目录自动兼容：项目根目录启动时读写 `data/accounts.txt`，`build` 目录启动时读写 `../data/accounts.txt`，指向同一个文件。因此重新构建、删除 `build/` 都不会丢失已注册账号。
- 仓库里提交的是 `data/accounts.example.txt` 假模板。新克隆仓库时没有真正的 `data/accounts.txt`，第一次运行 CMake 配置会自动把示例复制成 `data/accounts.txt`；也可以手动执行：

```powershell
Copy-Item data\accounts.example.txt data\accounts.txt
```

- **`data/accounts.txt` 被 `.gitignore` 忽略，不能提交。** 它含有班级口令和明文密码，而且 Gitee 仓库是公开的。`git add .` 不会把它加入暂存区，也不要用 `git add -f` 强行提交。每位同学 / 每次换环境自行准备这个文件。

## Git 与 Gitee

远程仓库：<https://gitee.com/Dyemonth/math.git>（公开仓库），默认分支 `main`，远程名 `origin`。

整理前远程 `main` 上的旧版 `MathViz` 提交没有删除，已完整备份到远程分支 `backup/mathviz-existing-main`；现在 `main` 对应这份规范的 `math_viz` 课程设计。

本项目已经完成的首次初始化命令如下（仅供以后新建项目参考，当前仓库无需重复执行）：

```powershell
cd C:\Users\admin\Desktop\math_Viz
git init -b main
git config user.name "你的 Gitee 昵称"
git config user.email "你的 Gitee 绑定邮箱"
git add .
git status                       # 确认没有 data/accounts.txt、build/、*.exe、.vscode/
git commit -m "chore: 初始化 math_viz 工程并配置 CMake"
git remote add origin https://gitee.com/Dyemonth/math.git
git push -u origin main
```

当前仓库日常使用（在项目根目录执行）：

```powershell
git status                       # 查看哪些文件改了
git diff                         # 查看具体修改内容
git add CMakeLists.txt src\某个文件.cpp include\某个头文件.h
git commit -m "feat: 说明这次完成了什么"
git push
```

Gitee 使用 HTTPS。首次推送若弹出登录框，用户名为 Gitee 昵称或绑定邮箱，密码处填写 Gitee 私人令牌（Personal Access Token），不要把令牌写进命令、URL 或文件。换电脑重新获取代码：

```powershell
cd $env:USERPROFILE\Desktop
git clone https://gitee.com/Dyemonth/math.git math_Viz
cd math_Viz
# 按上文重新配置、构建，并按需准备 data\accounts.txt
```

## 本次整理说明

- 保留了原有菜单、账号和各数学模块的业务流程，没有整体重写。
- 唯一需要搬动实现的业务模块是高精度计算：原来整个 `class big_int` 写在头文件里，使用私有成员、成员函数和运算符重载，既属于面向对象，又让声明和实现混在一起。现改为 `include/high_pre_com.h` 中只留 `struct big_int` 纯数据结构和普通函数声明，全部算法和表达式求值流程放到 `src/high_pre_com.cpp`，对外仍由菜单调用 `evaluateExpression()`。
- 高精度四则运算对正负数、括号和除以零测试通过；登录、注册以及从根目录 / `build` 目录启动的数据读写测试通过。
