# codemath_lab · 数学谐振实验室（分类主菜单 / 算法透视 / 手动步进过程监控）

**单文件、离线、无后端**的交互式数学求解可视化。打开 [index.html](index.html) 即可运行：登录界面 → 主菜单 → 实验台（**副菜单 / 二级菜单 + 宽幅参数主控台**）→ 原 C++ 实时求解动画。

本轮依据用户指定的 `C:\Users\admin\Desktop\codemath_lab` 按**当前工作树**重新核对并编译。该路径解析到 `C:\Users\admin\Desktop\数学之美(2)\数学之美`（Git 基线 `52bac8f`）；任务期间该目录的源文件已有 `codemath_lab` 品牌更名并在 Git 暂存区中。可视化构建只读取源码，没有改写或提交这些文件；最终 WASM 已使用最新的 `main_menu.cpp` 文本重新编译。

## 原 C++ 过程监控（最新：手动步进 / 详细语法 / 变量变化）

**备份先于改动**：修改前文件为 1,937,931 字节，SHA256 `d9ae60d869c9ed5d7ea42efb74bf3f310b66b7cb0ead2477846fa4175bd98d89`。

- 工作区备份：[backup/index-before-process-monitor-20261228.html](backup/index-before-process-monitor-20261228.html)
- 桌面备份：`C:\Users\admin\Desktop\math_code可视化-过程监控前备份.html`
- 本轮手动步进版：`index.html`（1990883 字节，SHA256 `2b48063766a27689b3887706b1a8b42edfd5b2039f2d97bfe60f704e0878fdcc`）。
- 所有修改只涉及工作区副本、WASM 胶水/构建脚本与原源码的构建期生成副本；项目自己的 `src` 文件从未改写。

### 实现方式：原始 C++ 的构建期跟踪副本

- [wasm/make_algorithm_trace.py](wasm/make_algorithm_trace.py) 从原项目读取 `e.cpp / pi.cpp / def_int.cpp / diff.cpp / find_zerop.cpp / find_mp.cpp / sol_lin_equ.cpp / sol_qua_equ.cpp / matrix.cpp / change_base.cpp`，只在原算法已经计算出值之后插入 `mv_trace::log(...)` 日志；算法循环、条件、运算表达式没有重写（`diff.cpp` 只是把原来的内联表达式按原顺序存入三个临时变量，再按原式输出）。
- [wasm/mv_trace.hpp](wasm/mv_trace.hpp) 是构建期 helper。跟踪写入 [wasm/mathviz_glue.cpp](wasm/mathviz_glue.cpp) 新增的独立 `g_last_trace` 缓冲区，由 `mv_last_trace()` 读取。原 `g_last_output` 与 raw stdout 不变。
- `build_wasm.ps1` 编译这些生成副本（原 `high_pre_com.cpp` 继续用高精度专用跟踪生成器）。`inject_core.py` 注入最终单文件。
- JS 的 `parseTraceEvents()` 只拆分 `@@STEP@@` 事件行；`processMonitor` 只把数值格式化为文字、映射到对应源码语句并计算播放位置，不参与求解。
- 高精度是已有的逐操作栈事件（数字/运算符/括号入出栈、applyOp 结果）；其余十个算法现在也有独立轨迹。

### 右侧新增 PROCESS MONITOR · 过程监控面板

每个实验的右栏在算法透视下方显示：

1. **阶段标题**与原始 C++ 源文件/函数名。
2. **当前执行的原始语法/语句**（多行代码块，来自对应算法阶段）。
3. **实时变量卡**：显示原 C++ 此刻的循环索引、分支条件、区间端点、函数值、消元因子、矩阵下标、结果累加量等。
4. **进度条和步数**：显示 `MANUAL · 当前步 / 总步数`。**过程监控不再自动播放、不再跟随主时间轴换步**；只有点面板底部的手动按钮才变化。
5. **手动按钮**：`← 上一步`、`↺ 重置`、`下一步 →`。第 1 步时“上一步/重置”禁用，最后一步时“下一步”变为“已到末步”并禁用。右侧手动步进与左侧动画完全独立：点击按钮只改变过程监控，不暂停、不拖动、不影响左侧自动循环联播；左侧播放/暂停/单步按钮也不会推动右侧监控。切换实验或修改参数后监控自动回到第 1 步。

| 实验 | Process Monitor 的真实轨迹与变量 |
| --- | --- |
| 二分法零点 | 每个原 C++ 迭代的 `PROBE`（iter / a / b / mid / fmid / fa / fb）与 `UPDATE`（更新后的 a,b,fa,fb），最后 DONE；共 56 个事件；时长按轨迹长度延长到约 20 秒，方便看清区间收缩 |
| 三分搜索极值 | 原循环每轮的真实 ITER：iteration_count / left / right / mid / delta / f_left / f_mid / f_right；DONE 显示最终 x_opt,f_opt；24 事件约 11.5 秒 |
| 定积分 | `def_int()` 原循环的 `LOOP`：i / 中点 x / fx / s 累加和；`DONE`：n / h / s / result。大 n 时原 C++ 只按步长记录代表事件（界面标注“中间事件按步长采样”），默认 N=1 等小帧记录全部矩形 |
| 函数求导 | `derivative()` 的 EVAL：x / h / `func(x+h)` / `func(x-h)` / 中心差商；随帧 k 显示 h=10⁻ᵏ 的变化 |
| π 割圆术 | `calculatePiCircumference()` 的 ANGLE / SINE / DONE：terms / angle / sin_value / pi_value，逐帧显示不同内接多边形 N |
| π Leibniz | `calculatePiLeibniz()` 的 LOOP：i / denominator / 部分和；大 N 时按步长保留代表事件并保留末项；DONE 为最终值 |
| e 阶乘级数 | `calculate_e()` 的 INIT / 每轮 LOOP：i / term=1/i! / e 部分和 / DONE，逐帧 n=1…20 |
| 高斯消元 | `gaussianElimination()` 的真实 PIVOT（k,maxRow,pivot）、SWAP、每行 ELIM（k,i,factor,消元后 A[i][k],b[i]）、BACK（i,sum,x[i]）与 DONE；默认3×3共11个事件 |
| 矩阵运算 | `mul()` 每次 `i,j,k` 累加后的真实元素值（8事件）；`add()/sub()` 每格 i,j 与结果；`power()` 的 POWER_ACCEPT/POWER_SQUARE/POWER_HALVE 指数二分；`transpose()` 的 i,j 与转置值；DONE |
| 进制转换 | `changeBase()` 的 PARSE（i,字符,d,decNum 从左向右累加）→ DIV（商,余数,res 从低位取余）→ DONE（inBase,outBase,res） |
| 高精度计算 | 原有真实栈轨迹的 PROCESS MONITOR 视图：VALUES/OPS/BRACKETS 栈内容、当前栈事件、APPLY 操作与结果；13步动画与右栏三栈柱状图同帧更新 |

### 过程监控专项实测

- **跟踪源验证：44/44 项通过，浏览器 console error / warning 0。** 11 个实验注册的 `mv_last_trace` 均返回真实事件；原数值/结果与前一版一致抽查通过。事件覆盖：root 的 PROBE/UPDATE 共56步、extremum 24步、quadratic DELTA+分支、integral 采样 LOOP+DONE 共52步、derivative 7个 h 级、π-circle 26个 N 级、e 22步（含 INIT/DONE）、linear 11步、matrix 9步、base 6步、high 13个栈事件。
- **手动步进专项验证（改造后实测所有 11 个实验）**：初始为第 1 步；等待期间主画布 playhead 继续走，但过程监控的 index/stage/vars 完全不变；点“下一步”后 index 从0→1、语句和变量确实切换；再点→2；点“上一步”→1；点“重置”→0；到末步时下一步禁用。11 个实验逐一验证了首步稳定、下一步改变阶段/变量。随后按“左侧自动联播、右侧手动”要求解耦：6/6 项实测通过——点击右侧 Next/Prev 前后左侧 `state.playing` 仍为 true，visualTime/playhead 持续增长，右侧步骤独立；高精度点击下一步也不会改动左侧 frameIndex/playhead。
- π 切到 Leibniz 后监控自动切为级数采样步骤的 `i`、分母和后部分和；高精度 APPLY 步骤显示三栈状态与结果入栈。
- 390×844 下过程监控与手动按钮仍可用，页面无横向溢出。右侧遥测栏可纵向滚动查看更多卡片。
- 最新预览：[全部11个过程监控手动步进汇总](preview-process-monitor.jpg)、[二分法 UPDATE 实时变量与按钮](preview-process-root.png)、[高斯消元 ELIM 实时变量](preview-process-linear.png)、[高精度 APPLY 与手动按钮](preview-high-stack.png)。
## 算法透视动画（最新：每个实验都展示所用算法）

**备份先于改动**：改动前工作副本大小为 1,914,262 字节，SHA256 `4ffcbfd8f4f03f6c5783f58468aa3d858844659233f1df501297006f82ef676a`。

- 工作区备份：[backup/index-before-algorithm-lens-20261228.html](backup/index-before-algorithm-lens-20261228.html)
- 桌面备份：`C:\Users\admin\Desktop\math_code可视化-算法动画前备份.html`
- 最终新版：`index.html`（SHA256 `d9ae60d869c9ed5d7ea42efb74bf3f310b66b7cb0ead2477846fa4175bd98d89`，1,937,931 字节），从备份复制后修改；两台桌面工作副本已同步为相同哈希。

### 每个实验的 ALGORITHM LENS · 算法透视

在实验台右侧遥测栏最上方新增“算法透视”玻璃卡片，**所有动画随原播放/暂停/单步/倍速/时间轴一起运动**，暂停时定格在当前算法状态。它不新增后端，也不在 JS 中执行或重写求解算法：

| 实验（含子方法） | 动画展示的算法 | 具体动画 |
| --- | --- | --- |
| π · 割圆术 | 循环 + 顶点指针 | 小圆轨道上光点绕圆旋转，显示 N 条边、单条边长 `2·sin(π/N)`、当前估计 |
| π · Leibniz 级数 | for 循环 + 累加器 | 指针 k 从 0 向右端 N−1 移动，显示当前项数、交替项 `±1/(2k+1)`、部分和；切换算法时卡片即时换为 track 模式 |
| e · 阶乘级数 | 递推阶乘 + 累加循环 | 循环指针 n 扫过 `1…N`，显示部分和与累加项 `1/n!` |
| 定积分 · 中点矩形法 | for 区间扫描 | 指针 i 沿区间从左到右扫过 N 个矩形中点，显示步长和当前累加面积 |
| 导数 · 中心差商 | h 收缩循环 + 双探针 | 指针指向 `x−h / x₀ / x+h`，显示循环 k、步长 h 与当前差商 |
| 零点 · 二分法 | 区间双指针 | 发光的 mid 指针在 lo、hi 指针之间摆动，显示 `lo`、`hi`、返回根 |
| 极值 · 三分搜索 | 三分区间四指针 | l / m₁ / m₂ / r 四个指针刻度与移动的三分探针，显示搜索区间、min/max 模式、极值点 |
| 线性方程组 · 高斯消除 | 主元行指针 + 增广矩阵 | 右侧实时增广矩阵网格，主元指针逐行下移并高亮整行，显示消元步骤和 C++ 成功状态 |
| 矩阵运算 | 多重循环 / 下标指针 | 2×2 结果网格上的当前 cursor 逐格移动并呼吸发光；乘法显示 `i→j→k` 三重循环，加法/减法 i→j，幂为重复乘法，转置为 i↔j |
| 进制转换 | 按位位置指针 | 输入字符串逐位变成数字盒，高亮从最右位向左移，显示进制路径与 C++ 结果 |
| 高精度计算 | 栈式表达式求值（VALUES / OPS / BRACKETS） | 三条柱状栈高随原 C++ 事件实时变化，卡片显示当前事件如 PUSH_BRACKET/APPLY，右侧数值同步显示三栈项数；APPLY 时从 `[0,1,1]` 变为 `[1,1,0]` 已实测 |

此外，一元二次方程为 **求根公式判别式分支**动画：`Δ>0 两实根 / Δ=0 重根 / Δ<0 共轭复根` 三个节点根据原 C++ 返回类型高亮当前分支（实根、重根、复根三个预设切换均实测）。高精度实验原有的表达式扫描、数字/运算符飞入栈、两数弹出轨迹、结果回栈、括号配对弧线/对勾继续保留，并与右栏三栈柱状动画同时运行。

**真实性边界**：高精度卡片与主画布的三栈项数、事件、结果是原 C++ 增插桩后的真实日志；其他实验的指针/网格高亮是依据原 C++ 返回值与播放时间制作的教学示意动画，指针相位不代表内部迭代日志。数值结果仍全部来自原 `src/` 编译的 C++，算法透视不参与求解。

![11 个实验的算法透视卡片汇总](preview-algorithm-lens.jpg)

### 算法透视专项实测

- **55/55 项自动化断言通过；console error / warning 0；** 两轮审计中修复了切换实验瞬间的陈旧模型读取（`computed` 加保护）以及三张卡片的机制副标题缺失。
- 11 个实验逐一点击进入，算法透视均在右侧栏顶部、有算法名与机制说明、变量卡片、规则/公式摘要；无横向溢出。
- 检查了动画确实随时间推进：割圆术顶点角度变化；二分/极值指针位置变化；derivative/e/integral 指针 `left` 随播放变化；网格与数字盒高亮节点/动画名存在；高精度栈柱随 APPLY 更新；Leibniz 切换卡片更新；二次方程三个分支结果与高亮一致。
- 1440×900、1366×768、390×844 下算法透视存在且无水平溢出；右侧栏可独立纵向滚动。下方原遥测与来源卡片仍保留。
- 预览：[二分法算法透视](preview-algorithm-lens-root.png)、[高斯消元主元矩阵](preview-algorithm-lens-linear.png)、[高精度三栈+动画](preview-high-stack.png)。

## 分组菜单与高精度运算动画（本轮新增）

- **先备份，再改副本**：改动前原件 SHA256 `c583533743803d0b617cf64a0dfff2a6c31bf6602a9e66580b0ca153b8e04cbf`。字节级备份在 [backup/index-before-submenu-grouping-20261228.html](backup/index-before-submenu-grouping-20261228.html) 和桌面 `math_code可视化-分组前备份.html`；备份没有被修改，新版从备份复制后编辑。
- **五个主题主菜单**：函数与方程（零点捕获、函数极值、一元二次方程）；微积分（定积分、函数求导）；求近似值（圆周率、自然常数）；线性代数（线性方程组、矩阵运算）；数与精度（进制转换、高精度计算）。11 个实验一一归属，无删除、无重复。
- **主题副菜单**：主菜单点主题卡片进入该主题的副菜单。副菜单有“返回主菜单总览”、五个主题的快速切换按钮、更大的实验卡片（说明 + 原 C++ 桥接名 + 源码文件标签）。实验页的返回按钮会回到原主题副菜单；副菜单再返回主菜单总览。

- **实验台侧栏随副菜单限定（最新）**：进入某主题的实验后，左侧只显示该副菜单内的实验，不再列出其他主题。例如“数与精度”只显示“进制转换 / 高精度计算”；侧栏标题也变为该主题副菜单。五个主题均已逐一实测。
- **高精度栈动画 v2（更生动的过程动画）**：
  - 表达式源字符随 C++ 事件移动高亮：当前扫描 token 有扫描光束；NUMBER/PUSH_OP 的光点沿曲线飞入对应 VALUES / OPS 栈顶，PUSH_BRACKET 同时飞向 OPS 与 BRACKETS 两栈。
  - `APPLY` 时，从 VALUES 栈弹出的两个操作数盒子实际沿轨迹飞出，面板展示完整精确算式；计算结果以发光光点飞回 VALUES 栈顶，栈顶框放大淡入并有同心到达光环。
  - 括号匹配不再只是计数变化：读到右括号时，源表达式中真正的 `(` 与 `)` 同时亮起，之间有流动虚线桥；中央面板画出括号对、呼吸弧线、匹配对勾和 `brackets.top() == expected → brackets.pop()`；BRACKETS 栈同时显示开括号残影上浮淡出、空槽有到达光环。括号内运算进行时，源表达式里的这对括号持续保持青色配对高亮；`POP_BRACKET` 时 OPS 栈里的左括号再上浮离开。
  - 这些轨迹/高亮只依据上一帧与本帧 C++ 日志以及源字符串位置映射，不增加 JS 解析或算术。连续帧内动画随浏览器每帧的 `visualTime/playhead` 平滑推进，可暂停在半空光点、匹配弧线或结果落栈的瞬间；默认 13 步 × 1.2s，共 15.6s，可调倍速或拖动时间轴。
- **高精度栈动画（原 C++ 输出驱动）**：
  - 不改写原仓库、不在 JS 重写表达式解析或四则算术。构建时 [wasm/make_high_precision_trace.py](wasm/make_high_precision_trace.py) 从**原 `src/high_pre_com.cpp`** 生成构建副本，只在原 `evaluateExpression()` 的 `values/ops/brackets` 入栈、括号匹配弹出、`applyOp` 运算处插入 stdout 日志，然后由 Emscripten 编译这份带日志的原函数副本；原文件未动。
  - 日志打印 `stack<big_int>` 数字栈、`stack<char>` 运算符栈、`stack<char>` 括号栈，以及每次 `applyOp` 的左右操作数与原 `big_int` 结果。JS 只解析这些 stdout 事件并驱动 Canvas 动画，不做任何高精度计算。
  - 默认 `(12345678901234567890+98765432109876543210)*3-7` 得到 13 个 C++ 栈事件（包括 `(` 入栈、`+` 入栈、右括号匹配弹出、连续退栈计算、结果压回数字栈），动画总长 15.6 秒，与原有播放/暂停/单步/倍速/拖动时间轴完全联动。
  - 动画画面实时展示 VALUES 数字栈 / OPS 运算符栈 / BRACKETS 括号栈，面板显示当前事件、两个大整数的完整算式和精确结果；右侧遥测同步显示三栈长度与 C++ 步骤。另两个预设（24 位平方−1、负数截断除法）和自定义合法表达式同样由 C++ 栈事件驱动；“大数乘减”与“负数截断除法”仅使用原始 `big_int` 四则运算。
  - 无效表达式仍走原有校验/原 C++ 报错路径；源码映射抽屉显示原 `evaluateExpression()`。

## 0. 简化后的登录 / 注册操作（最新）

登录卡片不再摊开大量模式、导入与导出说明，主流程只保留：

- **表单**：登录 / 注册两个标签；用户名、密码；注册时多一个班级口令。
- **示例模式**：表单下方仅一行轻提示 `student01 / 202620262026` + “一键填入”；注册时提示班级口令 `MATH2026`、密码示例。示例仅本次页面会话。
- **使用真实账号文件**：一个全宽主按钮。选择 `codemath_lab\data\accounts.txt` 后，区域简化为“真实账号已连接 · accounts.txt · 可登录/注册 · 保存时申请写回”，只留“更换 / 断开”两个小按钮；登录用 TXT 已有账号。注册成功后先尝试申请写权限并写回原 TXT。
- **只读回退**（实际 Edge 的 `file://` 可能禁止 `createWritable`，或授权被拒）：页面立即切换为只读模式并显示“导出更新后的 TXT”按钮。注册仍由原 C++ 成功完成，不会显示英文异常栈或谎称已写回。

## 1. 接入方案：B（原始 C++ → WebAssembly）

项目只有命令行程序，没有 HTTP / WebSocket / RPC 接口，因此没有可直连的方案 A。本轮仍采用方案 B，未新建任何后端：

- 原项目 **12 个 C++ 源文件**（含账号菜单 `main_menu.cpp` 与 11 个数学模块）直接用 Emscripten 7.0.5 编译为 WASM。
- [wasm/mathviz_glue.cpp](wasm/mathviz_glue.cpp) 只是极薄胶水层：参数写入原函数的 `std::cin` 风格输入流、捕获原函数的 `std::cout/std::cerr`、把原函数结果解析回 JS；不实现任何数学求解、密码规则或账号比较。
- 编译器 `SINGLE_FILE` 模块与 Vue 3、KaTeX、全部字体、CSS、UI JS 都内嵌进同一个 `index.html`（约 1.90 MB）。运行时只有对本地 `index.html` 的一个文件请求。

### 1.1 登录 / 注册：同样调用项目自己的 C++

本轮新增了真正的登录门和可用的登录/注册流程，**不是前端假登录**：

| 功能 | 原始 C++ 函数（`src/main_menu.cpp`） | 胶水出口与做法 |
| --- | --- | --- |
| 读取账号数据 | `read_accounts_from_file()`、`accounts_file_path()` | 原 `main_menu()` 内部调用，读取 Emscripten 内存文件 `/data/accounts.txt` |
| 登录验证 | `main_menu()` 的菜单项 `1` 分支（包含原账号数组的明文相等比较、`登录成功!` / `用户名或密码错误!` 输出与 `bool` 返回） | `mv_login(username,password)` 把 `1 / 用户名 / 密码` 喂给原函数，返回原 `main_menu()` 的 `bool`。失败时追加原菜单退出项 `3`，让原循环正常结束 |
| 注册 / 班级口令 | `main_menu()` 的菜单项 `2` 分支，比较 `class_key` | `mv_register(classKey,username,password)` 喂入 `2 / 班级口令 / 用户名 / 密码 / 3`；示例模式读取内置示例文件 `MATH2026`，导入真实文件后读取真实首行 |
| 密码规则 | `check_key(std::string)`（长度 12、至少含一个数字、不能含大小写英文字母） | 由原 `main_menu()` 内调用；前端只展示原 C++ 返回/报错，不在 JS 重新实现规则 |
| 追加账号 | `write_account_to_file(name,key)` | 由原注册分支调用，写入 Emscripten MEMFS 的 `/data/accounts.txt` |

**演示凭据（项目自带假数据）：**

```text
班级口令：MATH2026
用户名：  student01
密码：    202620262026
```

- 编译时用 `--embed-file <codemath_lab>/data/accounts.example.txt@data/accounts.txt` 将**示例文件**嵌入虚拟文件系统。真实的 `data/accounts.txt`（GBK、含个人密码）**没有进入 HTML**，也不会被上传或发送到任何位置。
- 原 C++ 始终把注册结果写入 **MEMFS `/data/accounts.txt`**。页面另外提供把这份真实 C++ 结果保存到本地 TXT 的桥接，见下一节“账号复用与真实 TXT 写回”；没有后端或数据库。
- 旧版登录函数中 `main_menu()` 读取 `cin`、验证失败会在 EOF 循环；胶水用追加退出项只负责让原函数良好返回，没有在 JS 重写认证。**静态页面的账号校验不构成真实安全机制**；真实凭据请保留在本地 `data/accounts.txt`，不要上传到公开仓库。

### 1.1.1 账号复用与真实 TXT 写回（本次注册修复）

**为什么一开始只能用示例班级口令？** 页面为避免把真实账号/口令嵌入公开静态 HTML，编译时只内嵌了 `data/accounts.example.txt`，班级口令是 `MATH2026`。所以直接输入真实 `data/accounts.txt` 的班级口令会被原 C++ 的 `class_key错误!` 分支拒绝。这不是示例口令的 `check_key()` 或注册丢失，而是当时页面没有载入真实账号数据。

**现在如何用真实账号注册并长期复用？**

1. 在登录/注册卡片底部点击 **“使用真实账号文件”**（页面下方有导入/导出按钮）。
2. 在 Edge / Chrome 弹出的系统文件选择器中，选择 `C:\Users\admin\Desktop\codemath_lab\data\accounts.txt`，允许本地读取/编辑。浏览器通过 File System Access API 将该文件的**原始字节**放入 WASM 的 `/data/accounts.txt`；不联网上传，页面也不解析口令。
3. 注册页会显示“本机导入 / 可自动写回原 TXT”。使用该文件第一行的**真实班级口令**和新用户名、12 位合规密码提交，仍由原 C++ `main_menu()` / `check_key()` / `write_account_to_file()` 校验与追加。
4. 注册成功后，原 C++ 把新账号写入 MEMFS。页面在注册点击仍持有用户激活时用 `queryPermission/requestPermission({mode:"readwrite"})` 申请写权限；若浏览器批准，再通过 `FileSystemFileHandle.createWritable()` 把更新后的字节写回选中的真实 TXT。只有在写入成功时才提示“已自动写回原 TXT”，之后：
   - 刷新页面后重新点“使用真实账号文件”，即可用新账号登录；
   - 项目原来的 `build\codemath_lab.exe` 也可以直接用这个新账号登录（共用同一份文件）。
5. **重要真实环境限制**：实际 Edge 在 `file://` 下可能拒绝 `createWritable()`（用户实测报 `SecurityError: The request is not allowed by the user agent or the platform in the current context.`）。现在遇到此错误会立即切换为只读状态、清除原始英文异常、保留 C++ 注册成功提示，并显示 **“导出更新后的 TXT”** 按钮。点击下载 `accounts.updated.txt`（内容等于原文件 + 原 C++ 新追加的账号行），替换 `data\accounts.txt` 后即可长期复用，命令行程序也能登录。“断开”只恢复页面内置副本，不会动磁盘文件。

**编码与换行**：真实 `data/accounts.txt` 有中文 GBK/混合编码和 CRLF。导入时只在字节层把 CRLF 规范为 LF，模拟 Windows 文本模式给原 C++ `fgets()` 的视图，避免 `class_key`/密码末尾残留 `\r`；不会转码或修改任何字符。写回/导出的是规范 LF 的原始字节 + 原 C++ 追加行，Windows 命令行和网页都能读取。真实原文件在浏览器成功写回前保持原样。

**隐私**：真实账号文件仍然没有进入 `index.html` 或任何服务器；刷新后页面默认回示例源，需要你再次授权载入。Edge 159 在 `file://` 下 `isSecureContext=true`，`showOpenFilePicker` 与 `createWritable` 函数存在，但函数存在不代表平台会放行写权限；必须准备上面的只读导出回退。Firefox/Safari 没有同等级写回 API 时，同样使用“只读导入 + 下载替换”流程。

### 1.2 数学内核：完全沿用上一轮的原 C++，并继续以最新源码重新编译

| 页面 | 复用的原始 C++ 文件与函数 | 胶水出口 |
| --- | --- | --- |
| π 割圆术 / Leibniz | `src/pi.cpp` → `calculatePiCircumference()` / `calculatePiLeibniz()`、`getValidInput()` | `mv_pi_circle(sides)` / `mv_pi_leibniz(terms)` |
| e 阶乘级数 | `src/e.cpp` → `calculate_e()` | `mv_e(terms)` |
| 定积分 · 中点法 | `src/def_int.cpp` → `def_int(double (*f)(double))`、`x2/sin_x/cos_x/tan_x/ln_x/ex` | `mv_integral(fnId,a,b,n)`；曲线取样 `mv_eval(fnId,x)` |
| 求导 · 中心差商 | `src/diff.cpp` → `derivative(double (*func)(double))` | `mv_derivative(fnId,x,h)` |
| 二分法零点 | `src/find_zerop.cpp` → `find_zero()`、`t1–t4` | `mv_root(fnId,a,b)` |
| 极值 · 三分收缩 | `src/find_mp.cpp` → `find_extremum()`、`f/g/h` | `mv_extremum(fnId,mode,a,b)` |
| 线性方程组 | `src/sol_lin_equ.cpp` → `gaussianElimination(n,A,b,x)` | `mv_solve_linear(n,A,b,x)` |
| 一元二次方程 | `src/sol_qua_equ.cpp` → `solve_quadratic_equation()` | `mv_quadratic(a,b,c)` |
| 矩阵运算 | `src/matrix.cpp` → `mul()/add()/sub()/power()/transpose()` | `mv_matrix(op,A,B,exponent)` |
| 进制转换 | `src/change_base.cpp` → `changeBase()` | `mv_change_base(number,inBase,outBase,letterCase)` |
| 高精度整数 | `src/high_pre_com.cpp` → `evaluateExpression()`、`applyOp()`、`big_int_*()` | `mv_high_precision(expression)` |

- 未编译用于 CLI 外壳的 `main.cpp / menu.cpp / head.cpp / bri_intro.cpp`；前端只取代外壳，数学与账号业务仍来自项目 C++。`matrix.cpp` 两处 `move` 限定警告是原源码风格，不影响编译。
- 数值动画原则不变：π、e、积分、求导的轨迹通过按不同 N / n / h **逐次调用原 C++ 函数**获得；`mv_eval` 只是调用原项目 `x2…t4` 读函数值来画曲线/矩形，不加入新数学公式。前端只负责输入渲染、几何画法、误差/倍率解码和动画。
- `wasm/compat/bits/stdc++.h` 仅是将 Emscripten libc++ 标准头转发的编译兼容层，无项目算法。

## 2. 交互层级（本轮重点重做）

### 2.1 第一层：电影级登录界面

- 深空星野、缓慢漂移的轨道光环、π 核心、Jay 式玻璃卡片、大字号“让每一个数字，在光里显形。”品牌宣言。
- 登录 / 注册两个大标签；大号描边输入框、显示/隐藏密码、空值与换行检查、错误提示由原 C++ `main_menu()` 的返回与 stdout 生成。
- 演示凭据票券；“填入示例账号”只填写表单，真正校验仍在用户点击登录后进入 C++。
- 错误尝试、注册时的错误口令/不合规密码、注册成功预填、退出后清空密码、成功登录进入主菜单，全部已用 Edge 实际操作验证。

### 2.2 第二层：五主题主菜单 → 主题副菜单

- 登录成功后进入独立 **MAIN MENU · 主菜单**大厅（不是窄侧栏伪装）。
- 顶部显示已通过 C++ 校验的用户、`ONLINE` 状态、退出按钮。
- 主菜单总览是 **5 张主题卡片**：函数与方程、微积分、求近似值、线性代数、数与精度。每张卡片有独立的色彩、符号水印、中文主题、英文副题、简短说明与该主题下的实验名称。
- 点击主题卡片进入它的 **副菜单**：更大的实验卡片、原 C++ 桥接名徽标、另外四个主题的快捷切换栏、返回主菜单总览按钮与页脚返回入口。实验页的侧栏与面包屑按钮会显示“主题名 · 副菜单”，点击返回刚才的主题副菜单；再点“返回主菜单总览”回到五主题。
- 主菜单与副菜单在较矮窗口可纵向滚动：1440×900 五主题全部显示；1024×768 三列两行、390×844 单列，不会压缩或横向溢出；副菜单在 1366×768、1440×900、390×844 均实测可读可进入。原 11 张迷你实验卡片样式保留在主题副菜单中并放大。

### 2.3 第三层：实验台内的副菜单（二级菜单）+ 宽幅参数主控台

实验台保留原 C++ 动画画布、公式玻璃条、播放控制与实时遥测。旧版窄右栏参数已移出并重构为画布下方、横贯主内容区的 **参数主控台 / Command Deck**：

- 左侧是明确标注的 **二级菜单 / SUBMENU**：所有算法方法、函数、操作都从原先挤在窄栏的按钮升级为独立的大尺寸按钮区：
  - π：割圆术 / Leibniz 级数；e：轻量演示 n=10 / 双精度 n=20；
  - 定积分、求导：六个函数选择；零点：四个目标函数；
  - 极值：f/g/h 三个函数（min/max 大开关在主控台参数区）；
  - 线性方程组：2×2 平面 / 3×3 空间；一元二次：两实根 / 重根 / 共轭复根示例；
  - 矩阵：A·B / A+B / A−B / Aⁿ / Aᵀ；进制：大写 / 小写；高精度：三个表达式预设。
- 右侧是 **参数输入 / PARAMETERS**：大号发光滑块（N、n、h 等）、增高数字框、更大的矩阵输入格、明显的高亮焦点与重置示例按钮。
- 主控台随当前实验切换主题色；布局在 1440×900 及 1366×768 使用宽屏横向结构，手机自动折叠为上下区块，所有输入可操作。
- 右侧遥测新增 **PROVENANCE · 执行来源**：显示登录用户、原 `main_menu.cpp` 身份网关、当前 `source file`、C++ 源码映射入口、退出按钮及 WASM boot 耗时。
- 原生能力仍可用：播放 / 暂停 / 单步 / 重播 / 时间轴、0.5×/1×/2×、滚轮缩放 / 拖拽 / 双击复位、误差曲线 LOG/LIN 切换、源码映射抽屉（原函数名、真实 stdout、源码节选）。

## 3. 运行

```powershell
Start-Process C:\Users\admin\Documents\deepseek-harness\default-workspace\index.html
```

或直接双击 [index.html](index.html)。无需服务器、Node、Python、Emscripten 或联网；所有依赖为内嵌源码/数据 URI。需要支持 WebAssembly 的现代浏览器（推荐 Edge / Chrome 最新版）。

## 4. 编译 / 重建

### 4.1 Emscripten（仅重新编译 C++ 时需要）

已实测工具链 **Emscripten 7.0.5**。可安装 emsdk：

```powershell
cd C:\Users\admin\Documents\deepseek-harness\default-workspace
git clone --depth 1 https://github.com/emscripten-core/emsdk.git .wasm-tools\emsdk
cmd /c ".wasm-tools\emsdk\emsdk.bat" install latest
cmd /c ".wasm-tools\emsdk\emsdk.bat" activate latest
```

若 `em++` 已在 PATH 可跳过。脚本也会查找工作区 `.wasm-tools\emsdk\upstream\emscripten\em++.exe`。本次临时工具链在验证完成后已清理，不属于交付物。

### 4.2 一键重新编译原项目 C++（含登录代码）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\wasm\build_wasm.ps1
```

实际执行的核心动作：

- 输入源码为 `C:\Users\admin\Desktop\codemath_lab\src` 下 **12 个 `.cpp`**：`main_menu.cpp` + `e.cpp/pi.cpp/def_int.cpp/diff.cpp/find_mp.cpp/find_zerop.cpp/matrix.cpp/sol_lin_equ.cpp/sol_qua_equ.cpp/change_base.cpp/high_pre_com.cpp`。
- 使用 `-O3 -std=gnu++17 -fexceptions -fno-rtti`；Emscripten 异常捕获开启以保留原高精度代码 `throw`。
- `-sMODULARIZE=1 -sSINGLE_FILE=1 -sEXPORT_NAME=createMathVizCore -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=1 -sFORCE_FILESYSTEM=1`。
- `--embed-file C:\Users\admin\Desktop\codemath_lab\data\accounts.example.txt@data/accounts.txt`。
- 导出 `_mv_login/_mv_register`、所有数学/内存导出，以及用于本地 accounts.txt 导入/写回桥接的 Emscripten `FS`；输出 `.web-build/generated/mathviz_core.js`（约 482 KB，含 WASM 与嵌入示例账号；构建脚本还会调用 `make_high_precision_trace.py`，由原 `high_pre_com.cpp` 生成只增加 stdout 栈日志的构建副本，原源码不写入）。精确列表在 [wasm/build_wasm.ps1](wasm/build_wasm.ps1)。
- 注意：**不要把 `--embed-file` 换成真实 `data/accounts.txt`**，否则公开 HTML 会携带真实明文密码。若想更换公开演示凭据，先创建新的假示例文件再编译。

### 4.3 更新单文件 index.html 内嵌的核心

交付的 `index.html` 已内嵌最终产物。修改 C++ 并重新编译后执行：

```powershell
python .\wasm\inject_core.py
```

只替换 `<script data-core="mathviz-wasm">…</script>` 中的 Emscripten 模块；保留登录界面/主菜单/主控台/全部样式。已实测产物重复注入一致。

## 5. 实际验证记录

### 已实测通过

- **Node 24.19** 直接加载新的 Emscripten 模块测试：
  - 原 `main_menu()` 登录：示例账号成功返回 1；错误密码/用户名返回 0 且 raw stdout 有原“用户名或密码错误!”；
  - 原注册分支：错误班级口令、弱密码（含字母）被拒绝；`MATH2026 + newton + 123456789012` 成功；随后登录新账号成功；
  - 数学导出如 π 与原算法值正确。
- **Microsoft Edge 159 headless + Playwright，真实 `file://` 页面**：
  - **68 项断言全部通过；控制台 error / warning 0；请求仅本地 `index.html` 1 个，无网络/后端**；
  - 登录门初始布局、错误凭据错误消息、原 C++ 注册错误分类、注册成功→登录→主菜单用户身份、退出清空密码；
  - 主菜单 11 张卡片与四领域、菜单卡片尺寸与无滚动截断；
  - 从主菜单进入每个实验室，切换副菜单并核对真实 C++ 输出；包括 π 两法、e n=10/20、积分 sin/x²、求导 sin/ln、零点多项式/非法区间、极值 f min/max、线性 3×3→2×2→奇异、二次三类及 a=0、矩阵五运算、进制多进制/大小写/非法字符、高精度 24 位平方减一/负数截断除法/非法括号；
  - 宽幅输入主控台存在性、二级菜单/参数区标签、无横向内部溢出、遥测面板不溢出；线性增广矩阵修正后输入格恢复 3×2 行列排布；
  - 原源码映射抽屉开合、播放暂停/下一步/重播/倍速、滚轮缩放/双击复位、顶部面包屑与侧栏“主菜单”返回、登录退出；
  - 1440×900：登录、主菜单、全部 11 个实验页截图复核；
  - 1366×768：主菜单、求导、线性方程组（3×3 实际输入）、矩阵、高精度、定积分页实测完整显示；
  - 主菜单滚动专项复测：修复前 1536×730 卡片被压到 147px 且 `scrollHeight=clientHeight`、滚轮无法移动；修复后卡片保持 182–184px 最小舒适高度，1536×730、1366×650、1280×720、1024×600 滚轮均可滚到最大位移并露出最后一行与页脚；1440×900 仍无需滚动；390×844 由页面正常滚动到底。
  - 390×844：登录、主菜单两列卡片、实验台及命令台均无横向溢出；退出后滚回登录顶部。
- **注册专项修复验证（最终版本，Edge headless，控制台 0 错误）**：
  - 复现旧问题：不导入真实文件时真实班级口令被拒，错误分类 `班级口令错误`；示例 `MATH2026` 注册成功，证明原注册功能本身正常。
  - 只读导入真实 `data/accounts.txt`：MEMFS 与原文件（仅 CRLF→LF）哈希一致；真实班级口令注册成功；原 C++ 追加字节正确；导出下载的 `accounts.updated.txt` 与内存更新文件逐字节一致；新账号登录成功、退出再登录成功、刷新后不残留真实凭据；13/13 断言通过。
  - 可写回路径：使用与 `FileSystemFileHandle` 同接口的本地测试 handle，模拟真实磁盘文件；导入后状态为 `writeback`，C++ 注册成功自动调用 `createWritable/write/close`，仅一次写入，写回的字节等于原文件规范行尾 + 新账号行；重新打开页面并载入该持久化文件后，新账号成功登录；5/5 断言通过。
  - 写回权限被拒：`queryPermission/requestPermission` 被拒、或 `createWritable()` 抛 `SecurityError` 时，页面自动切 `accountWriteMode="readonly"`，显示“导出更新后的 TXT”按钮，清除原始英文异常和 authRaw；已实际下载并核对导出字节等于原文件规范化行尾 + 新注册行。授权成功路径（prompt → granted）也以 mock handle 验证写回一次成功。
- 自检修复的真实问题：Vue 挂载根节点 phase 类未生效→改为显式响应式同步；菜单淡出残留在 lab 网格导致页面被滚动/裁切→退场立即脱离布局并阻止根滚动；遥测标签重复；增广矩阵网格被错误 CSS 覆盖为单列；手机端退出后滚动位置未复位。

### 分类主菜单 + 高精度栈动画专项实测（最新最终构建）

- **67/67 项断言通过；浏览器 console error / warning 0；外部请求 0（只有本地 `index.html`）。**
- 主菜单 5 张主题卡，计数依次 3 / 2 / 2 / 2 / 2，11 个原实验 ID 全覆盖且无重复。
- 每个主题的副菜单只列出所属实验；主题快速切换高亮正确；逐一点击 11 个实验均进入正确原实验页并产生真实结果；用侧栏与顶部面包屑两种返回路径，均回到原主题副菜单；再从副菜单返回 5 主题总览。
- 高精度默认表达式产生 13 个顺序栈事件：`PUSH_BRACKET → NUMBER → PUSH_OP → NUMBER → CLOSE_BRACKET → APPLY + → POP_BRACKET → PUSH_OP × → NUMBER → APPLY × → PUSH_OP − → NUMBER → APPLY −`。第 4 步三栈长度为 VALUES=2、OPS=2、BRACKETS=1；第 6 步 `APPLY +` 得到 `111111111011111111100` 并压回 VALUES；依赖栈优先级的 `(A+B)*3-7` 最终 `333333333033333333293` 与原 C++ 相同。播放自动推进帧，暂停/拖动/Step 等共享原播放器。
- 另外两个预设：24 位平方−1、负数截断除法的 `/` 运算均由原 C++ 栈事件返回，精确结果与独立大整数校验一致；语法错误继续显示校验且无异常崩溃。
- 响应式：1440×900 主题总览单行五列、1366×768 五列全显示、1024×768 三列两行可滚动且无横向溢出；390×844 主菜单单列、主题副菜单单列可滚动，高精度三栈动画在手机宽度无横向溢出。
- 备份文件 SHA256 与分组前原版完全一致；桌面副本同步；重建过程没有修改原项目 `src/`。仪表输出中新增的 `@@TRACE@@` 行仅用于动画帧解析，不进入用户看到的“原始 C++ stdout”面板。


### 未实测 / 边界

- 未在 Firefox、Safari、真实手机或平板、旧浏览器上实际运行；Canvas 2D + CSS/DOM，无 WebGL 依赖。
- 未通过断网虚拟机测试，但网络监听确认只请求本地文件，所有依赖为内嵌 Data URI；无外部 CDN 运行时依赖。
- 无头自动化无法操作用户本机的原生文件选择弹窗，因此“系统弹窗里手选真实原文件并授权内核实际改盘”这一步没有自动点击验证；已确认 Edge 的 API 可用，并用遵循 File System Access 写回接口的 handle 完整验证了导入→注册→写回→重新载入登录链路；只读导入→导出→替换流程已用真实文件字节验证。未做真实并发/安全渗透测试；静态本地登录不应用于真实敏感系统。
- 未穷举原 CLI 所有错误输入；对原程序已知危险的悬空表达式等由前端保守输入检查阻止（不改数学结果）。
- 可视化构建没有修改或提交原 `codemath_lab` 仓库，也未把网页推送到 Gitee；原目录中任务期间已有的暂存改动保持原样。

## 6. 文件清单

```text
backup/index-before-submenu-grouping-20261228.html   分组前原版字节级备份（与旧版 SHA256 一致）
index.html                 最终交付：单文件离线应用（登录 + 五主题主菜单 + 主题副菜单 + 实验参数副菜单 + 栈动画高精度）
preview.png                登录门实测截图（1440×900）
preview-main-menu.png      五主题分类主菜单实测截图（1440×900）
preview-submenu-calculus.png 微积分主题副菜单实测截图（1440×900）
preview-high-stack.png     高精度栈动画 + PROCESS MONITOR 实时栈变量（1440×900）
preview-process-monitor.jpg  11 个实验 PROCESS MONITOR 代码与变量汇总
preview-process-root.png   二分法 PROBE 真实 C++ 迭代变量（1440×900）
preview-process-linear.png 高斯消元 ELIM 真实 C++ 变量（1440×900）
preview-high-flying.png    高精度栈动画：大整数光点飞入 VALUES 栈的中间帧（1440×900）
preview-algorithm-lens.jpg     11 个实验的算法透视卡片汇总预览
preview-algorithm-lens-root.png 二分法区间指针算法透视实测截图（1440×900）
preview-algorithm-lens-linear.png 高斯消元主元行指针实测截图（1440×900）
preview-command-deck.png   原实验台 / 算法副菜单 + 参数主控台实测截图（π，1440×900）
WEB_README.md              本说明
wasm/
├── mathviz_glue.cpp       约 360 行薄 C++ 胶水（含 mv_login / mv_register 驱动，无 JS/后端）
├── build_wasm.ps1         一键编译原始 C++（12 源文件，嵌入示例账号，调用下方 trace 生成器）
├── make_high_precision_trace.py  从原 high_pre_com.cpp 生成只加日志的构建副本；不改原文件，不重写算法
├── make_algorithm_trace.py  为其余 10 个原算法生成独立跟踪副本（只插入日志）
├── mv_trace.hpp           构建期日志 helper（独立 trace buffer）
├── inject_core.py         将新编译核心原位注入 index.html
└── compat/bits/stdc++.h   Emscripten libc++ 头文件转发兼容层
```

临时目录 `.wasm-tools / .web-build / .web-tools` 及更早的预览文件已清理，不属于交付物。

桌面同步文件名：`math_code可视化index.html`、`codemath_labindex.html`（均为本轮最终版）；原版桌面备份：`math_code可视化-分组前备份.html`。
