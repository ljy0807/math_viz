# Web 端说明 · 深空数学天文台

[根目录 index.html](index.html) 是由仓库源码合成的**单文件、完全离线**的可视化应用。它没有业务后端、HTTP API、查询参数驱动的服务器逻辑或运行时网络依赖；双击即可进入认证、星图和 11 个计算观测舱。运行时需要支持 WebAssembly、Canvas 2D、ES2017+ 的现代浏览器，推荐近期 Edge/Chrome。

> 不要手改 `index.html`。它由 `python scripts/build_web.py` 从 `web/` 与 `.web-build/generated/math_viz_core.js` 生成；改源码后按下方流程重建即可。

## 1. 三幕结构与视觉系统

| 幕 | 内容 |
| --- | --- |
| **ACT I · 身份之门** | 深空渐变、星野流星、轨道 π 核心、玻璃认证卡；登录/注册 ARIA tabs、示例票券、密码显隐；底部账号星图 dock（接入/更换、导出备份、恢复演示）揭示三种账号来源及脏状态。 |
| **ACT II · 研究星图** | 四片星域卡片：`SPECTRUM 常数光谱`（π、e）、`ANALYSIS 分析剧场`（定积分、求导、零点、极值）、`ALGEBRA 代数晶体`（方程组、二次方程、矩阵）、`NUMBER 数字星环`（进制、高精度）。每张卡只列真实实现的实验，共 11 个。 |
| **ACT III · 数学谐振观测舱** | 左栏全实验导航（桌面）/抽屉（窄屏），主舞台带实时 Canvas、标题、原生读数与播放控制，右栏实验参数、即时校验、读数、源文件、可展开数值数据表；顶部“原生证据”打开原生 `<dialog>`。 |

色彩不是固定一套：每个实验切换 `--accent / --accent-rgb / --accent2` 与配套图景（割圆星环、阶乘光芒、中点填光、割线切线、二分信标、曲率光谷、水晶交面、复平面根、矩阵晶格、数字棱镜、∞ 星环）。Manrope（界面）、JetBrains Mono（数字）、Newsreader（标题）以 woff2 base64 内嵌；沿用项目原有字体资产，不产生外部字体请求。

可访问性：跳转主内容链接、原生按钮/标签、键盘可操作 tabs 与分段按钮、`aria-selected/pressed/expanded/current`、实时读数 `aria-live`、原生对话框焦点管理、明显 `:focus-visible`、Canvas 可聚焦并支持空格/左右/加减号。`prefers-reduced-motion: reduce` 时 CSS 非必要动效停止，动画默认直接展示最终原生帧；用户可显式播放。窄屏无横向溢出，读数和 transport 位于绘图之下，切换实验/返回星图会复位滚动。

## 2. 源码模块与合成链

```text
web/
├── index.template.html       三幕语义 DOM、对话与占位符
├── assets/fonts.css          内嵌变量字体
├── styles/
│   ├── core.css              颜色/基础/按钮/对话框/可访问性
│   ├── auth.css              身份之门
│   ├── menu.css              研究星图
│   ├── lab.css               观测舱桌面/紧凑/平板/手机断点
│   └── motion.css            关键帧与 reduced-motion
└── src/
    ├── config.js             产品、星域、11 实验元数据、预设、初始状态
    ├── api.js                ccall 适配、格式化、MEMFS 与账号字节规范化/回滚
    ├── renderer.js           Canvas 宇宙背景、每实验绘图与动画、裁切与自适应标签
    └── app.js                状态机、控件、原生模型构建、动画时钟、账号完整性、事件

wasm/build_wasm.py → .web-build/generated/math_viz_core.js + build-info.json
scripts/build_web.py → 校验二者 → 内联为 index.html + web-build-info.json
```

`renderer.js` 与 `app.js` 在合成时置于同一严格模式 IIFE，核心仍由前一个内联脚本暴露全局 `createNativeCore`。合成器执行以下校验：WASM build-info 格式/产品、`createNativeCore` 存在、artifact SHA-256、64 位小写 sourceHash、核心与前端模块不含 `</script`、CSS 不含 `</style`、模板每个占位符恰好一次、恰好两个内联脚本且没有引用外部 http(s) 的 script/link。产物以临时文件原子替换。

WASM 构建固定 Emscripten 3.1.6 与 flags，源文件列表明确列出（含账号/数学纯函数模块与结构化胶水，不含 CLI 外壳）。驱动排序哈希最终源码后编译到系统临时目录再复制，避免 WSL `/mnt` 上 `copystat` 失败；Windows 包装脚本会优先用本机 em++ 或退到 WSL。输出与源码有关，重建前先看 `.web-build/generated/build-info.json`。

## 3. 原生 ABI v2

唯一导出：

```c
const char* mv_dispatch(const char* method, const char* args); /* JSON UTF-8 */
```

`args` 是制表符分隔字段（`big.solve` 直接传原始表达式）。返回值是全局字符串，下一次调用覆盖；JS 在 `ccall` 后立即 `JSON.parse`。成功带 `"status":0`；校验/数学失败带非零 status 与中文 `message`（高精度用 `error`）；未知方法 127，异常/适配失败 126。界面只信状态码和字段，不解析 stdout。核心没有 `mv_login` 等旧名称或 `@@TRACE@@` 解析。

| 方法 | 参数（按顺序） | 成功回包关键字段 / 失败 |
| --- | --- | --- |
| `info` | 空 | api=2, product=math_viz, title, sourceHash, toolchain, accountCapacity=100, limits |
| `auth.reload` | 空 | status, count, message；重新由 C++ 从 MEMFS 载入 |
| `auth.login` | user, pass | status=0 成功；status=9 凭据错误；其他加载状态 |
| `auth.register` | classKey, user, pass | status=0 并追加 MEMFS；1 文件、2 格式、3 班级口令、4 用户名、5 重复、6 密钥、7 容量、8 写失败 |
| `e.frame` | n (1…20) | n, value, term（第 n 项 1/n!） |
| `pi.leibniz` | terms (1…1e8) | n, value |
| `pi.inscribed` | sides (3…1e6) | n, value |
| `eval` | family, id, x；family∈integrand,extremum,zero | status, value（非有限为 JSON null）；只调用已有函数指针 |
| `integral.solve` | fnId 0…5, a, b, n | id, a, b, n, value；定义域/非有限/参数错误分别非零 |
| `integral.slice` | fnId, a, b, n, index | x, width, value（C++ 计算的中点切片） |
| `derivative.solve` | fnId, x, h | id,x,h,value,leftPoint,rightPoint,leftValue,rightValue；极点/不可分辨/非有限拒绝 |
| `zero.solve` | fnId 0…3, a, b | status 0 或 4（达到上限警告）, root,residual,iterations,steps[{left,right,mid,fmid}]；不夹点/域错误非零 |
| `extremum.solve` | fnId 0…2, mode(1 最小/0 最大), a, b | id,mode,x,value,evaluations；内置多项式解析最优，未知函数 id 拒绝 |
| `linear.solve` | n, A 按行 n² 个, b n 个 | n, x[]；最大32阶，缩放主元，奇异/非有限/参数错误 |
| `quadratic.solve` | a, b, c | a,b,c,kind(0 复/1 重/2 两实),re1,im1,re2,im2；a=0、非有限、根溢出有状态 |
| `matrix.multiply` / `add` / `subtract` | r1,c1,r2,c2,A 行优先,B 行优先 | rows,cols,values[]（十进制字符串，避免 JS 丢低位）；尺寸/溢出状态 |
| `matrix.transpose` | rows, cols, entries | rows,cols,values[] 字符串 |
| `matrix.power` | rows, cols, exponent, entries | rows,cols,values[] 字符串；指数 0…1e9；过大结果溢出拒绝 |
| `radix.solve` | number, inBase, outBase, letterCase(1 大/2 小) | input,inBase,outBase,letterCase,value；空、非法字符、越界等状态 |
| `big.solve` | 原始表达式字符串 | status=0, value（完整十进制字符串）；status=1,error |

`info.sourceHash` 与 `index.html` 的 `<meta name="math-viz-source">` 必须一致，否则启动幕显示失败而不是继续使用不可信产物。原生证据对话框展示最近一次有意义调用的 method/args、格式化 JSON、来源 `src/*.cpp`、toolchain 与完整 sourceHash；支持复制（Clipboard 不可用时回退 selection/execCommand 并如实提示）。

## 4. 实验模型：显示数据从哪里来

| 实验 | UI 参数 | 原生调用与帧 | Canvas 与读数 |
| --- | --- | --- | --- |
| π | 割圆术/Leibniz、内接边数 3…192、项数 10…1e5 | 逐级真实调用 `pi.inscribed` 或 `pi.leibniz`；另取 `pi.inscribed(1e6)` 为参考星轨 | 内接多边形同心光/交替和收束；主值当前帧 value，参考值直接显示 C++ 返回 |
| e | 5/10/15/20 阶 | `e.frame(1…maxN)` | 每阶真实 term 亮度光芒；主值部分和，读数显示 term、参考 e(20) |
| 定积分 | 6 函数、a/b、8…128 等分 | 校验最终 `integral.solve`；每个加密档 `solve`，每个矩形 `integral.slice`；曲线 160 点 `eval integrand` | 中点矩形与曲线都由返回坐标绘制；只显示原生 n/value/slices，无 JS 定义域或误差计算 |
| 求导 | 6 函数、x、h | `derivative.solve` 返回中心差商、左右点与值；中心 f(x) 和 220 点曲线 `eval` | 曲线、C++ 左右割线点、用原生斜率绘制的切线；窗口范围仅坐标映射 |
| 零点 | 4 函数、a/b | `zero.solve` 的真实 steps；每步画缩小区间、中点与 f(mid)；220 点曲线 `eval zero`（非有限 null 断开） | 末帧锁定 root/residual；显示真实迭代、左右端点、f(mid)，无 JS 计算区间宽度 |
| 极值 | f/g/h、min/max、a/b | `extremum.solve`；230 点曲线 `eval extremum` | 最优点与值来自回包；宽/平坦多项式显示精确解析位置和 evaluations=1 |
| 线性方程组 | 2/3 阶预设或编辑 A/b、提交 | `linear.solve` 回包 x[]；2阶两条直线用用户输入系数画（仅几何），交点为原生解；3阶画三坐标平面与原点至原生解向量 | 主值向量格式化为 7 位有效数字；读数每分量来自回包 |
| 一元二次 | a/b/c 或四预设 | `quadratic.solve` | 复平面两光点由原生实/虚部映射；主值按 kind 排列原生根；系数回显也来自回包 |
| 矩阵 | 2×2 A/B、运算、幂指数 | `matrix.multiply/add/subtract/power/transpose`；显示 values 精确字符串 | 晶格与两条基矢由原生数值近似作图；主值与读数始终用精确字符串，不转为 Number 显示 |
| 进制 | 字面量、输入/输出 2…36、大小写 | `radix.solve` | 棱镜输入输出 glyph 与光点来自回包；主值原样字符串 |
| 高精度 | 原始表达式、预设、4096 上限 | `big.solve(expression)` 原始字符串 | 无限符号与装饰性数字环；主值、数据表完整显示 C++ 结果字符串，不截断精度 |

「启动原生演算」提交参数或 Select/分段按钮改变算法才重建模型；纯文字输入不逐键重算，只标记 dirty。原生错误时主读数明确写“本次观测被拒绝”、显示核心中文状态、停止 transport，不保留旧图当新结果。数据表展开后显示原生全部帧/字段，错误时也安全展示拒绝状态。

## 5. 账号星图完整性

### 5.1 三态模型

| mode | 进入方式 | 注册后的行为 |
| --- | --- | --- |
| `demo` | 启动默认；MEMFS 初始为嵌入的 `accounts.example.txt` | 原生成功 → dirty=true；新账号仅本次会话 MEMFS，提示刷新会回示例；可导出备份。 |
| `writeback` | 支持 `showOpenFilePicker` 并选中文件、读取/规范化/C++ reload 均成功 | 持有本地 FileSystemFileHandle。原生注册成功先 `dirty=true; hasBackup=false`，立即捕获当次内存字节与局部 handle，`await persistSnapshotToHandle(handle, bytes)`。成功 dirty=false 并明确提示“已安全写回原文件”。 |
| `readonly` | 浏览器无 picker 用 `<input type=file>`；或 picker 读取后只读接入；或写回失败降级 | 原生仍可注册到本会话，dirty=true；提示只读、仅本次会话，引导导出。 |

**单写者/失败封闭**：提交期间 `authBusy=true` 且账号 dock 按钮禁用，阻止并发注册/导入/重置；写回参数是捕获的局部 handle 与不可变快照，不读取之后可能改变的全局状态。只有 `write` 和 `close` 都成功才清 dirty。权限拒绝、`createWritable` 或写入/关闭失败时，模式降为 `readonly`、handle 清空、MEMFS 新账号保留且 dirty=true，回到登录页预填新用户名，显示含真实原因与“请立即导出备份”的持久错误；不会再次尝试覆盖原文件。退出或切页不会悄悄清掉该降级状态；恢复演示才重置。

### 5.2 导入、导出与复位

- **导入候选原子验证**：限制 2 MB；先保存当前 MEMFS 字节；写入候选并 `auth.reload`。C++ 拒绝时恢复旧字节并再次 reload；失败后原账号表与 handle 均不变。成功才切换账号来源状态并清空登录/注册敏感字段。取消选择不做事、不报错。
- **规范化（JS 仅适配文件字节，不判断账号业务）**：去 UTF-8 BOM；按行优先严格 UTF-8 解码，若该行非合法 UTF-8 则严格尝试 GB18030（兼容旧 GBK 中文用户名）；移除 `\r`、拒绝 NUL、剔除文件末尾空行，以 LF 连接并补末尾单个 LF。空文件、越界、无法解码均拒绝。C++ 才是用户/密码/班级口令/格式的最终校验者。
- **导出备份**：始终读取当前 MEMFS 快照生成 `text/plain;charset=utf-8` Blob，下载名 `accounts-utf8.txt`，内容 UTF-8 + LF，包含本次会话新增账号。成功仅表示**已生成备份**，不会伪称已写回；`hasBackup=true`。随后恢复演示不再弹“未备份”确认（只读降级时仍保留真实 dirty 标记并显示已导出备份）。
- **恢复演示**：若 `dirty && !hasBackup`，用原生 `<dialog>` 确认可保留/接受；取消不改任何状态。确认后写回启动时捕获的 demo 快照、C++ reload、重置三态字段与敏感表单、清消息。已导出或未修改时直接恢复。
- **存储边界**：不使用 localStorage/sessionStorage/Cookie，不向网络发送账号。真实文件字节仅在用户选文件后由内存读取。静态网页与明文本地账号文件不是强安全机制，演示假数据与真实本地文件请分开。

## 6. 验证范围与复现

三套测试的命令见主 [README](README.md)。最终实测：原生严格零警告 + 16 CLI 场景；WASM 核心 14 回归组；真实 Edge headless 14 组浏览器验收（0 console/page errors），其中包含直接 `file://` 打开及零外部请求。

浏览器套件自己启动本地临时 HTTP 服务，仅返回合成后的 `index.html`；不请求其他资源。测试包含两个 mock handle 场景：成功写回断言句柄收到的字节恰为规范旧行 + 新账号行；失败写回断言错误可见、未完成写入、模式只读、会话账号仍可登录、真实下载备份含新账号且可恢复演示。默认回退文件输入用真实的 GBK/CRLF fixture 通过 `filechooser.setFiles` 选取并逐字节核对导出为 UTF-8/LF。未在 headless 中点击系统原生 picker 对话框；真实浏览器/操作系统权限弹窗仍可能影响首次写回，应用对该路径有显式失败降级。

未覆盖 Firefox/Safari、真实手机硬件、渗透/并发压力；Web 是本地课程展示而非生产认证。生成式旧文档、旧备份和历史预览已清理；可回归的契约以当前源码、构建元数据与测试为准。
