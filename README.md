# math_viz · 数学谐振实验室

一个 **C++17 课程设计命令行程序**，以及由同一份最终 `src/` C++ 驱动的 **深空数学天文台** 离线 Web 应用。项目保留过程式风格：基本类型、`std::vector`、普通 `struct` 与自由函数；没有新增业务后端，也没有把数学运算搬到 JavaScript。

![数学谐振实验室 · 高精度计算观测舱](docs/preview/high-desktop.png)

## 立即体验

### Web（推荐）

直接用支持 WebAssembly 的现代 Edge / Chrome 打开根目录的 [index.html](index.html)。它是约 **0.96 MB 的单文件离线应用**：字体、CSS、应用脚本与 base64 WASM 全部内嵌，不请求 CDN、后端或任何外部资源，也不需要 Node/Python/Emscripten 才能运行。

演示账号（假数据，可公开）：

```text
班级口令：MATH2026
用户名：  student01
通行密钥：202620262026
```

登录后可点“填入示例”。三幕流程为：**身份之门 → 研究星图（4 星域）→ 数学谐振观测舱（11 个实验）**。实验台支持播放/暂停、逐帧、倍速、真实时刻表、读数、数值数据表与“原生证据”面板；在窄屏下侧栏改为抽屉，读数和控件按移动端重排。系统开启 `prefers-reduced-motion` 时默认停在最终真实帧，仍可手动播放。

### 原生 CLI

需要 CMake ≥ 3.16 和支持 C++17 的编译器。已验证环境：Windows、MinGW g++ 15.2、CMake 4.5.2、Ninja。

```powershell
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
.\build\math_viz.exe
```

没有 Ninja 时可把生成器换成 `"MinGW Makefiles"`；Linux/macOS 可使用默认生成器。首次配置若找不到 `data/accounts.txt`，CMake 会把公开的 [accounts.example.txt](data/accounts.example.txt) 复制过去作为演示数据；也可以手动 `Copy-Item data\accounts.example.txt data\accounts.txt`。账号按运行目录在 `data/accounts.txt` 或 `../data/accounts.txt` 查找。该文件是**本地明文课程演示数据**，已被 Git 忽略，请勿存放真实敏感凭据。仓库的 [.gitattributes](.gitattributes) 强制源码、文本示例与生成 HTML 使用 LF，避免 Windows `core.autocrlf` 改变嵌入账号字节或指纹。

CLI 保留原菜单：简介、e、π（Leibniz/割圆术）、矩阵、定积分、求导、线性方程组、零点、极值、一元二次方程、进制转换、高精度计算。Windows 控制台在入口切换 UTF-8，源码按 UTF-8 编译。

## 界面一瞥

| 身份之门 | 研究星图 |
| --- | --- |
| ![认证界面](docs/preview/auth-desktop.png) | ![四片星域](docs/preview/menu-desktop.png) |
| **零点捕获** | **移动端** |
| ![二分信标与原生读数](docs/preview/root-desktop.png) | ![移动端零点捕获](docs/preview/root-mobile.png) |

以上均为当前最终构建在真实 Edge 中运行的截图。旧版 `preview-*` 与 `backup/` 历史快照已移除，不再作为交付物。

## 数值真实性边界

所有业务结果、迭代轨迹、采样点、曲线点、根、矩阵项与账号状态都来自最终 `src/` C++：

- WASM 胶水 [math_viz_glue.cpp](wasm/math_viz_glue.cpp) 只解析字段、调用纯函数并序列化 JSON；只有 `mv_dispatch(method, args)` 一个导出，不捕获或解析中文 stdout。
- Web 逐帧调用 C++：π 的不同边数/项数、e 的 1…20 阶、积分不同划分数及每个中点矩形切片、导数的左右邻域、二分的真实 `steps`。绘图曲线也由 C++ 的已有函数指针逐点返回。
- JS 只做 ABI 调用适配、数值格式化、Canvas 坐标映射、绘制与光效。界面不显示在 JS 中二次计算的误差、区间宽度等派生业务数值——需要展示的量直接采用 C++ 回包字段。
- 渲染器仅用三角函数、旋转、渐变、随机星点等做几何动画和装饰；不求解问题、不生成业务读数。

## 最终 C++ 结构

| 模块 | 主要纯函数（可供 CLI 与 WASM 共用） | 说明 |
| --- | --- | --- |
| [pi.cpp](src/pi.cpp) | `leibniz_pi_value`、`inscribed_pi_value` | 两种 π 逼近；内接多边形半角公式 |
| [e.cpp](src/e.cpp) | `e_series_at`、`parse_positive_integer` | 阶乘级数部分和与新项 |
| [def_int.cpp](src/def_int.cpp) | `integrate_midpoint`、`integration_slice_at`、`integrand_by_id` | 中点积分、整区间定义域检查（tan 极点、ln 正半轴）、有限性保护、真实矩形切片 |
| [diff.cpp](src/diff.cpp) | `differentiate`、`differentiate_by_id` | 中心差商、完整邻域定义域和可分辨步长检查 |
| [find_zerop.cpp](src/find_zerop.cpp) | `locate_zero` | 二分求根，返回真实左右端点、中点、`f(mid)` 与迭代数 |
| [find_mp.cpp](src/find_mp.cpp) | `optimize_extremum` | 对内置 f/g/h 使用已知单调/对称性，覆盖宽区间和重根附近；任意函数指针保留网格+黄金分割的启发式 |
| [sol_lin_equ.cpp](src/sol_lin_equ.cpp) | `solve_linear_system` | true scaled partial pivoting、更宽精度回代、非有限拒绝，核心支持至 32 阶 |
| [sol_qua_equ.cpp](src/sol_qua_equ.cpp) | `quadratic_solve` | 实/重/共轭复根统一结构；稳定 q 公式、溢出明确报错 |
| [matrix.cpp](src/matrix.cpp) | `matrix_multiply`、`matrix_add_checked`、`matrix_subtract_checked`、`matrix_power_checked`、`matrix_transpose_checked` | 复用 `big_int` 完整精确求和再检查 `long long` 范围，抵消不会误报溢出 |
| [change_base.cpp](src/change_base.cpp) | `convert_radix` | 2…36 进制、无符号幅值支持 `LLONG_MIN`、大小写与严格字面量校验 |
| [high_pre_com.cpp](src/high_pre_com.cpp) | `big_int_evaluate` | 显式运算符栈的纯函数任意精度整数求值；无递归、支持连续一元号和表达式错误状态 |
| [main_menu.cpp](src/main_menu.cpp) | `load_accounts_from_file`、`account_login`、`account_register` | UTF-8 原子写回账号业务；CLI 交互仅作薄包装 |

UI 的核心范围：矩阵实验为 2×2、方程组为 2/3 阶、积分化为 8…128 等分；纯 C++ 核心对矩阵/方程组支持到 32 阶、积分上限 `10000000`。高精度表达式最多 4096 字符、运算符嵌套深度 512，整数位数只受可用内存限制。极值的“精确最优”结论仅适用于界面提供的三个内置多项式；通用函数指针启发式不保证发现任意窄峰。

## 离线 Web 构建（可重复）

工具链固定验证为 **Emscripten 3.1.6**（驱动默认校验该版本；可用 `MATH_VIZ_EMSCRIPTEN_VERSION` 覆盖校验，但交付产物记录的是 3.1.6）。`wasm/` 下没有生成式跟踪副本、兼容假头文件或 stdout 解析器。

```powershell
# 1) 从最终 C++ 重建单文件 WASM 模块与 build-info.json
pwsh -NoProfile -File wasm\build_wasm.ps1

# 2) 将模块、字体、CSS 与模块化 JS 合成根目录 index.html
python scripts\build_web.py
```

- Windows 包装脚本优先使用显式 `-Emxx`、`$env:EMXX` 或 PATH 中的 `em++`；否则在 WSL 中调用 [build_wasm.sh](wasm/build_wasm.sh)。本机验证环境为 Windows + WSL Ubuntu 24.04 发行版 Emscripten 3.1.6；若 WSL 未自动挂载次级盘，脚本以 root 幂等挂载当前盘。Linux/macOS 直接 `bash wasm/build_wasm.sh`。
- 驱动 [build_wasm.py](wasm/build_wasm.py) 先验证版本，再对 `src/*.cpp`、`include/*.h`、胶水与嵌入示例账号计算排序 SHA-256 `sourceHash`，固定 flags 编译到系统临时目录后复制到 `.web-build/generated/`；记录 artifact SHA-256 和字节数。
- 源码包含真实中文 UTF-8、固定 `-finput-charset=UTF-8 -fexec-charset=UTF-8`、`-O2 -std=c++17`、`-sMODULARIZE=1 -sSINGLE_FILE=1 -sEXPORT_NAME=createNativeCore`，导出运行方法 `ccall,UTF8ToString,FS`，嵌入 `data/accounts.example.txt`（不是真实账号文件）。
- [build_web.py](scripts/build_web.py) 验证 `math_viz_core.js` 的 SHA-256 与 `build-info.json` 一致，检查脚本/样式终止符和单文件约束，把 `sourceHash` 注入 meta，将字体、5 个 CSS 模块、核心与 4 个 JS 模块内联。产物写入 `index.html` 与 `.web-build/generated/web-build-info.json`。
- `.web-build/` 是可再生产物目录，已被忽略；根目录 `index.html` 是可直接打开的交付成品。

最终核对指纹：

```text
C++ sourceHash  5b326d0bc885c368b428a53be6a5624f677519441690e43dfb9fef589b13bfce
WASM sha256     6b338471caa277da8f2b6ca15a37f2f058cfecd822a258ddd94a5d1dfbef05a9
WASM bytes      491414
index.html sha256 f45c9948a703edb9a3cd423972cceffae13958909495e63ee0f60b09029f3020
index.html bytes  961446
```

同版本产物与 HTML 哈希也写入 `.web-build/generated/web-build-info.json`；页面指纹由启动时的 `info.sourceHash` 与嵌入 meta 比对。上述 WASM 与 Web 均实际连续重建两次并得到相同哈希。更详细的 ABI、账号状态机与前端验收见 [WEB_README.md](WEB_README.md)。

## 测试与回归

仓库包含三套互相补充、均已实际执行的测试：

```powershell
# 原生 C++：严格警告 + 真实 CLI 集成；需要的头/库只有本机 C++ 编译器
python tests\native.test.py

# 生成后的 WASM 核心：Node 直接调用 mv_dispatch 的数值/边界/账号回归
node tests\core.test.cjs

# 可选、仅开发期：真实 Chromium 浏览器验收（运行时应用不依赖 Playwright）
npm install --prefix "$env:TEMP\mv-web-tools" playwright-core --no-audit --no-fund
$env:NODE_PATH = "$env:TEMP\mv-web-tools\node_modules"
python scripts\build_web.py
node tests\browser.e2e.cjs
```

- [tests/native.test.py](tests/native.test.py)：以 `g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic -Wconversion -Wshadow` 编译到临时目录，要求零警告；运行真实可执行文件的 16 个 CLI 场景，包括登录注册写回、BOM/CRLF、拒绝非法注册后文件字节不变、表达式一元号、积分/求导/极值边界、矩阵抵消与二次方程科学计数展示。
- [tests/core.test.cjs](tests/core.test.cjs)：14 个回归组，覆盖账号状态码与规范化文件、e/π、积分切片与溢出、导数邻域/相消、二分真实轨迹、极值宽区间、缩放主元、二次稳定求根、矩阵 64 位字符串及抵消、进制极值、高精度优先级/一元号/截断除法/50000 层输入拒绝/长度与深度上限。
- [tests/browser.e2e.cjs](tests/browser.e2e.cjs)：14 个真实浏览器测试组：单文件 HTTP 启动与指纹、`file://` 双击直开且零外部请求、认证错误与恢复、动画播放/暂停/单步/倍速/键盘、原生证据对话框及 Escape 分层、移动端抽屉和滚动复位、reduced-motion、1440×960 / 1366×768 / 390×844 布局；账号部分覆盖 UTF-8/GBK/CRLF 真实临时文件（[GBK fixture](tests/fixtures/accounts-gbk.txt)）经文件选择回退导入、只读注册、真实下载字节校验、未备份更改确认，以及用遵循 `queryPermission/createWritable/write/close` 接口的本地 mock handle 验证写回成功和失败降级。
- 浏览器默认可执行文件为 Windows Edge/Chrome 常见位置；其他平台用 `MATH_VIZ_BROWSER_EXE` 指定 Chromium。设置 `MATH_VIZ_SCREENSHOT_DIR` 可将预览截图输出到指定目录。

### 已实测结果与本轮修复

最终版本在实际环境中验证通过：

- 原生严格编译 **0 警告**；CMake/Ninja Release 构建成功并实际运行 CLI 登录与 e 计算；CLI **16/16** 场景通过。
- 生成的核心 **14/14** 组通过；重复运行 WASM 构建得到相同 artifact SHA-256；重复运行 Web 合成得到相同 HTML 哈希。
- 真实 Edge headless **14/14** 组通过，浏览器 `pageerror`/console error 为 0。账号 GBK→UTF-8/LF 迁移导出逐字节核对；写回失败时没有修改原句柄、内存账号仍可登录并切换只读、导出与确认复位均验证；`file://` 直接打开完成登录与原生定积分且无任何外部请求。

修复主线：高精度递归/未初始化/栈深度风险改为显式栈纯函数并支持必要一元语法；账号注册对 CRLF/无尾换行/BOM 的持久化与字节校验；积分/求导定义域与溢出；线性方程良态缩放被误判与输出格式污染；二次方程灾难性相消与巨大系数溢出；矩阵先溢出后抵消的误报；极值宽平坦区间错误；二分/零点和极值返回真实轨迹/状态而非虚构日志；WASM 流程从捕获 stdout/生成跟踪副本改为最终源码纯函数的结构化 ABI；清理不可信旧文档、历史备份和旧预览；新建完全离线的响应式旗舰前端。

### 已知限制

- 自动化只在 Windows + Edge (Chromium) 与原生 MinGW g++/WASM 工具链验证；未在 Firefox、Safari、真实手机硬件上实测。界面为 Canvas 2D + CSS/DOM，无 WebGL 必需项。
- File System Access 的原生系统文件选择窗口无法被 headless 自动点击；写回链路用同接口 mock handle 验证，输入回退路径用真实临时文件验证，下载用真实浏览器下载事件逐字节验证。首次写回仍可能被浏览器/操作系统拒绝，此时界面明确降级只读，不会谎称已保存；请导出备份并替换原文件。
- 网页是本地静态课程演示。账号文件为明文（课程原始约定），静态前端认证不是生产级访问控制；请勿将真实口令或敏感资料提交到公开仓库。
- 极值通用入口的启发式限制见上；Web 未暴露比 UI 范围更大的矩阵/线性阶数或积分精度。CLI 的大矩阵输出仍可能非常宽，属于终端展示而非计算错误。

## 仓库导览

```text
index.html                 最终离线单文件应用（由脚本生成并保留在仓库）
web/                       前端源码：index.template.html、styles/、assets/fonts.css、src/{config,api,renderer,app}.js
scripts/build_web.py       校验 WASM 指纹并合成 index.html
wasm/                      结构化 C++ 胶水与三平台构建入口（Python 驱动、PowerShell、Bash）
include/ src/              最终 C++ 头文件与实现，CLI 与 WASM 共用
data/accounts.example.txt  公开示例假数据；真实 accounts.txt 被忽略
tests/                     native.test.py、core.test.cjs、browser.e2e.cjs、GBK fixture
docs/preview/              当前构建的实测预览图（仅文档展示）
CMakeLists.txt             原生 CLI 构建
WEB_README.md              Web 架构、ABI 与账号完整性细节
```

项目不要求提交 `build/`、`.web-build/`、`.wasm-tools/`、`node_modules/` 或任何真实账号文件；这些模式已写入 [.gitignore](.gitignore)。
