/* ---- config.js · single source for product identity, experiments and display copy ---- */
const PRODUCT = Object.freeze({ id: 'math_viz', title: '数学谐振实验室', api: 2 });
const SECTORS = [
  { id: 'spectrum', index: '01', glyph: '✦', en: 'SPECTRUM', title: '常数光谱', italic: 'constants', accent: '#69e6ff', rgb: '105,230,255', desc: '追踪 π 与 e 的逼近轨迹。每一次加项、每一圈内接多边形，都由最终 C++ 重新计算。', ids: ['pi', 'e'] },
  { id: 'analysis', index: '02', glyph: '∫', en: 'ANALYSIS', title: '分析剧场', italic: 'analysis', accent: '#70ffd0', rgb: '112,255,208', desc: '把中点矩形、割线、二分区间与最优光点放进同一片可以凝视的分析现场。', ids: ['integral', 'derivative', 'root', 'extremum'] },
  { id: 'algebra', index: '03', glyph: '⊞', en: 'ALGEBRA', title: '代数晶体', italic: 'algebra', accent: '#b3a2ff', rgb: '179,162,255', desc: '让方程组、根与矩阵变换显形；精确累加、缩放主元与稳定求根全部来自原生核心。', ids: ['linear', 'quadratic', 'matrix'] },
  { id: 'number', index: '04', glyph: '∞', en: 'NUMBER', title: '数字星环', italic: 'numbers', accent: '#d8f56f', rgb: '216,245,111', desc: '穿过进制棱镜，越过浮点数边界，在星环里观看精确到任意位的整数。', ids: ['base', 'high'] }
];
const LAB_META = {
  pi: { id: 'pi', no: '01', glyph: 'π', title: 'π 的两种近似', short: 'π 级数 / 割圆', en: 'PI, MEASURED IN STARLIGHT.', kicker: 'SPECTRUM · SERIES', sector: 'spectrum', accent: '#69e6ff', rgb: '105,230,255', accent2: '#ffd38f', source: 'src/pi.cpp', frameMs: 360 },
  e: { id: 'e', no: '02', glyph: 'ℯ', title: '自然常数的阶梯', short: 'e 阶乘级数', en: 'E, CLIMBING THE FACTORIAL STAIRCASE.', kicker: 'SPECTRUM · TAYLOR', sector: 'spectrum', accent: '#ffc86b', rgb: '255,200,107', accent2: '#ff9bc0', source: 'src/e.cpp', frameMs: 420 },
  integral: { id: 'integral', no: '03', glyph: '∫', title: '定积分 · 光之切片', short: '定积分', en: 'AREA, GATHERED IN MIDPOINT LIGHT.', kicker: 'ANALYSIS · QUADRATURE', sector: 'analysis', accent: '#65ffd0', rgb: '101,255,208', accent2: '#58d2ff', source: 'src/def_int.cpp', frameMs: 520 },
  derivative: { id: 'derivative', no: '04', glyph: '∂', title: '函数求导 · 割线化切线', short: '函数求导', en: 'A SECANT BECOMES A TANGENT.', kicker: 'ANALYSIS · LOCAL CHANGE', sector: 'analysis', accent: '#ff8dbb', rgb: '255,141,187', accent2: '#ffd36e', source: 'src/diff.cpp', frameMs: 500 },
  root: { id: 'root', no: '05', glyph: '⊘', title: '零点捕获 · 二分信标', short: '零点捕获', en: 'HALVING THE DARKNESS, TWICE AS CLOSE.', kicker: 'ANALYSIS · BISECTION', sector: 'analysis', accent: '#74caff', rgb: '116,202,255', accent2: '#70ffd0', source: 'src/find_zerop.cpp', frameMs: 430 },
  extremum: { id: 'extremum', no: '06', glyph: '∇', title: '极值 · 曲率之谷与峰', short: '函数极值', en: 'WHERE THE CURVE RESTS.', kicker: 'ANALYSIS · EXTREMUM', sector: 'analysis', accent: '#b7a1ff', rgb: '183,161,255', accent2: '#ffbe75', source: 'src/find_mp.cpp', frameMs: 500 },
  linear: { id: 'linear', no: '07', glyph: 'Σ', title: '线性方程组 · 水晶交会', short: '线性方程组', en: 'PLANES IN QUIET COLLISION.', kicker: 'ALGEBRA · LINEAR SYSTEM', sector: 'algebra', accent: '#7fb4ff', rgb: '127,180,255', accent2: '#a89cff', source: 'src/sol_lin_equ.cpp', frameMs: 500 },
  quadratic: { id: 'quadratic', no: '08', glyph: 'λ', title: '一元二次方程 · 根的星图', short: '一元二次方程', en: 'WHERE THE PARABOLA MEETS THE AXIS.', kicker: 'ALGEBRA · QUADRATIC', sector: 'algebra', accent: '#ff9a82', rgb: '255,154,130', accent2: '#ffd66e', source: 'src/sol_qua_equ.cpp', frameMs: 500 },
  matrix: { id: 'matrix', no: '09', glyph: '⊞', title: '矩阵运算 · 线性变换之镜', short: '矩阵运算', en: 'THE GEOMETRY OF LINEAR MAPS.', kicker: 'ALGEBRA · MATRIX', sector: 'algebra', accent: '#62eadb', rgb: '98,234,219', accent2: '#80aaff', source: 'src/matrix.cpp', frameMs: 500 },
  base: { id: 'base', no: '10', glyph: '◈', title: '进制转换 · 数字棱镜', short: '进制转换', en: 'A PRISM FOR POSITIONAL DIGITS.', kicker: 'NUMBER · RADIX', sector: 'number', accent: '#d8f56f', rgb: '216,245,111', accent2: '#5ee0ff', source: 'src/change_base.cpp', frameMs: 500 },
  high: { id: 'high', no: '11', glyph: '∞', title: '高精度计算 · 无限整数', short: '高精度计算', en: 'AN ATLAS OF UNBOUNDED INTEGERS.', kicker: 'NUMBER · ARBITRARY PRECISION', sector: 'number', accent: '#c8adff', rgb: '200,173,255', accent2: '#6fe5ff', source: 'src/high_pre_com.cpp', frameMs: 500 }
};
const LAB_ORDER = ['pi', 'e', 'integral', 'derivative', 'root', 'extremum', 'linear', 'quadratic', 'matrix', 'base', 'high'];
const INTEGRAND_UI = [
  { id: 0, name: 'x²' }, { id: 1, name: 'sin x' }, { id: 2, name: 'cos x' },
  { id: 3, name: 'tan x' }, { id: 4, name: 'ln x' }, { id: 5, name: 'eˣ' }
];
const ZERO_UI = [
  { id: 0, name: '(x+2)(x−1)(x−3)' }, { id: 1, name: 'sin x' }, { id: 2, name: 'eˣ − 1' }, { id: 3, name: 'ln x' }
];
const EXTREMUM_UI = [
  { id: 0, name: '(x−1)²' }, { id: 1, name: '(x−1)³' }, { id: 2, name: '(x−1)⁴' }
];
const LINEAR_PRESETS = {
  2: { A: [['2', '1'], ['1', '-1']], b: ['7', '2'] },
  3: { A: [['2', '1', '-1'], ['-3', '-1', '2'], ['-2', '1', '2']], b: ['8', '-11', '-3'] }
};
const QUADRATIC_PRESETS = [
  { label: '两实根', a: '1', b: '-3', c: '2' },
  { label: '重根', a: '1', b: '-2', c: '1' },
  { label: '共轭复根', a: '1', b: '-2', c: '5' },
  { label: '极端量级', a: '1', b: '0', c: '-1e308' }
];
const HP_PRESETS = [
  { label: '大数乘减', expr: '(12345678901234567890+98765432109876543210)*3-7' },
  { label: '24 位平方 − 1', expr: '99999999999999999999999999*99999999999999999999999999-1' },
  { label: '负数截断除法', expr: '-1000000000000000000000000001/3' }
];
const LEIBNIZ_SCHEDULE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 200, 256, 320, 400, 512, 640, 800, 1000, 1280, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600, 32000, 40000, 50000, 64000, 80000, 100000];

function createInitialLabs() {
  return {
    pi: { method: 'circle', sides: '96', terms: '10000' },
    e: { maxN: '20' },
    integral: { fnId: '0', a: '0', b: '1', n: '32' },
    derivative: { fnId: '1', x: '1.2', h: '0.1' },
    root: { fnId: '1', a: '3', b: '4' },
    extremum: { fnId: '0', mode: '1', a: '-2', b: '4' },
    linear: { n: '2', A: LINEAR_PRESETS[2].A.flat(), b: [...LINEAR_PRESETS[2].b] },
    quadratic: { a: '1', b: '-3', c: '2' },
    matrix: { op: 'multiply', exponent: '2', A: ['2', '1', '0', '2'], B: ['1', '0', '1', '2'] },
    base: { number: 'FF', inBase: '16', outBase: '10', letterCase: '1' },
    high: { expression: HP_PRESETS[0].expr }
  };
}
