import type { LabId, LabParams, SectorId } from '../types/math';

export interface LabMeta {
  id: LabId;
  sector: SectorId;
  symbol: string;
  title: string;
  shortTitle: string;
  summary: string;
  formulaTex: string;
  sourceFile: string;
  defaultFrameMs: number;
}

export interface SectorMeta {
  id: SectorId;
  title: string;
  subtitle: string;
  ids: LabId[];
}

export const SECTORS: SectorMeta[] = [
  { id: 'spectrum', title: '常数逼近', subtitle: '割圆几何、交替级数与阶乘收敛', ids: ['pi', 'e'] },
  { id: 'analysis', title: '数值分析', subtitle: '积分竞速、差商误差、求根与极值', ids: ['integral', 'derivative', 'root', 'extremum'] },
  { id: 'algebra', title: '线性与代数', subtitle: '方程组 3D 平面、抛物线复根与矩阵变换', ids: ['linear', 'quadratic', 'matrix'] },
  { id: 'number', title: '离散与精度', subtitle: '短除进制棱镜与无限精度运算栈', ids: ['base', 'high'] }
];

export const LAB_META: Record<LabId, LabMeta> = {
  pi: {
    id: 'pi',
    sector: 'spectrum',
    symbol: 'π',
    title: '圆周率逼近与双算法竞速',
    shortTitle: 'π 双轨竞速',
    summary: '内接正多边形割圆术与 Leibniz 交错级数同屏对数误差竞速。',
    formulaTex: '\\pi \\approx 2n\\sin\\!\\left(\\frac{\\pi}{2n}\\right) \\quad \\text{vs} \\quad 4\\sum_{k=0}^{N-1}\\frac{(-1)^k}{2k+1}',
    sourceFile: 'src/pi.cpp',
    defaultFrameMs: 280
  },
  e: {
    id: 'e',
    sector: 'spectrum',
    symbol: 'e',
    title: '自然常数阶乘级数',
    shortTitle: 'e 阶乘级数',
    summary: '逐阶累积 1/n! 的部分和阶梯与超指数误差衰减。',
    formulaTex: 'e = \\sum_{k=0}^{n} \\frac{1}{k!}',
    sourceFile: 'src/e.cpp',
    defaultFrameMs: 240
  },
  integral: {
    id: 'integral',
    sector: 'analysis',
    symbol: '∫',
    title: '定积分三法竞速',
    shortTitle: '定积分竞速',
    summary: '中点法、梯形法与 Simpson 抛物拟合误差阶同屏对照。',
    formulaTex: '\\int_a^b f(x)\\,dx \\approx \\sum_{i=0}^{n-1} f\\!\\left(x_{i+1/2}\\right) h',
    sourceFile: 'src/def_int.cpp',
    defaultFrameMs: 380
  },
  derivative: {
    id: 'derivative',
    sector: 'analysis',
    symbol: '∂',
    title: '中心差商与误差权衡',
    shortTitle: '求导与误差',
    summary: '动态展示割线向切线收束，并绘制 O(h²) 与舍入误差 V 型曲线。',
    formulaTex: "f'(x) \\approx \\frac{f(x+h) - f(x-h)}{2h}",
    sourceFile: 'src/diff.cpp',
    defaultFrameMs: 260
  },
  root: {
    id: 'root',
    sector: 'analysis',
    symbol: '⊘',
    title: '二分法零点捕获',
    shortTitle: '二分求根',
    summary: '实时回放 C++ 溢出安全二分轨迹，支持智能相机追踪缩放。',
    formulaTex: 'm_k = \\frac{a_k + b_k}{2}, \\quad f(a_k)f(m_k) < 0',
    sourceFile: 'src/find_zerop.cpp',
    defaultFrameMs: 260
  },
  extremum: {
    id: 'extremum',
    sector: 'analysis',
    symbol: '∇',
    title: '黄金分割极值定位',
    shortTitle: '极值寻优',
    summary: '逐步淘汰非最优区间并锁死内置多项式的解析最优点。',
    formulaTex: '\\varphi = \\frac{\\sqrt{5}-1}{2}, \\quad \\min / \\max_{x \\in [a,b]} f(x)',
    sourceFile: 'src/find_mp.cpp',
    defaultFrameMs: 220
  },
  linear: {
    id: 'linear',
    sector: 'algebra',
    symbol: 'Σ',
    title: '线性方程组与 3D 平面交会',
    shortTitle: '线性方程组',
    summary: '平衡列主元消元，3×3 渲染真实 3D 方程平面，支持 2–6 阶求解。',
    formulaTex: 'A\\mathbf{x} = \\mathbf{b}, \\quad \\mathbf{x} \\in \\mathbb{R}^n',
    sourceFile: 'src/sol_lin_equ.cpp',
    defaultFrameMs: 420
  },
  quadratic: {
    id: 'quadratic',
    sector: 'algebra',
    symbol: 'λ',
    title: '一元二次方程实虚双视图',
    shortTitle: '二次方程求根',
    summary: '抛物线顶点/实根与复平面共轭根向量联动，稳定 q 公式抗相消。',
    formulaTex: 'ax^2 + bx + c = 0, \\quad q = -\\tfrac{1}{2}\\!\\left(b + \\operatorname{sgn}(b)\\sqrt{\\Delta}\\right)',
    sourceFile: 'src/sol_qua_equ.cpp',
    defaultFrameMs: 500
  },
  matrix: {
    id: 'matrix',
    sector: 'algebra',
    symbol: '⊞',
    title: '矩阵线性变换与精确运算',
    shortTitle: '矩阵与变换',
    summary: '2D/3D 空间网格形变演示，big_int 抵消安全精确求和，支持 2–6 阶。',
    formulaTex: 'C_{ij} = \\sum_{k} A_{ik} B_{kj}, \\quad A^m',
    sourceFile: 'src/matrix.cpp',
    defaultFrameMs: 420
  },
  base: {
    id: 'base',
    sector: 'number',
    symbol: '◈',
    title: '任意进制转换双阶段流',
    shortTitle: '进制转换',
    summary: '按权展开解码为十进制，再经除基取余短除栈生成 2–36 进制。',
    formulaTex: '(d_m\\cdots d_0)_{r_1} \\longrightarrow N_{10} \\longrightarrow (e_k\\cdots e_0)_{r_2}',
    sourceFile: 'src/change_base.cpp',
    defaultFrameMs: 280
  },
  high: {
    id: 'high',
    sector: 'number',
    symbol: '∞',
    title: '高精度整数运算符栈',
    shortTitle: '高精度计算',
    summary: '显式栈 Shunting-Yard 逐规约步演示，支持 4096 字符无损整数算术。',
    formulaTex: '\\mathbb{Z}_{\\infty}: \\; +,\\, -,\\, \\times,\\, \\div\\; (\\text{向零截断})',
    sourceFile: 'src/high_pre_com.cpp',
    defaultFrameMs: 360
  }
};

export const LAB_ORDER: LabId[] = [
  'pi', 'e', 'integral', 'derivative', 'root', 'extremum', 'linear', 'quadratic', 'matrix', 'base', 'high'
];

export const INTEGRAND_OPTIONS = [
  { id: 0, label: 'x²', tex: 'x^2' },
  { id: 1, label: 'sin x', tex: '\\sin x' },
  { id: 2, label: 'cos x', tex: '\\cos x' },
  { id: 3, label: 'tan x', tex: '\\tan x' },
  { id: 4, label: 'ln x', tex: '\\ln x' },
  { id: 5, label: 'eˣ', tex: 'e^x' }
];

export const ZERO_OPTIONS = [
  { id: 0, label: '(x+2)(x−1)(x−3)', tex: '(x+2)(x-1)(x-3)' },
  { id: 1, label: 'sin x', tex: '\\sin x' },
  { id: 2, label: 'eˣ − 1', tex: 'e^x - 1' },
  { id: 3, label: 'ln x', tex: '\\ln x' }
];

export const EXTREMUM_OPTIONS = [
  { id: 0, label: '(x−1)²', tex: '(x-1)^2' },
  { id: 1, label: '(x−1)³', tex: '(x-1)^3' },
  { id: 2, label: '(x−1)⁴', tex: '(x-1)^4' }
];

export function makeDefaultMatrix(n: number, kind: 'A' | 'B'): string[] {
  if (n === 2) {
    return kind === 'A' ? ['2', '1', '0', '2'] : ['1', '0', '1', '2'];
  }
  if (n === 3) {
    return kind === 'A'
      ? ['1', '1', '0', '0', '1', '1', '0', '0', '1']
      : ['2', '0', '0', '0', '1', '1', '1', '0', '1'];
  }
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (kind === 'A') out.push(i === j ? '2' : j === i + 1 ? '1' : '0');
      else out.push(i === j ? '1' : i === j + 1 ? '1' : '0');
    }
  }
  return out;
}

export function makeDefaultLinear(n: number): { A: string[]; b: string[] } {
  if (n === 2) return { A: ['2', '1', '1', '-1'], b: ['7', '2'] };
  if (n === 3) {
    return {
      A: ['2', '1', '-1', '-3', '-1', '2', '-2', '1', '2'],
      b: ['8', '-11', '-3']
    };
  }
  const A: string[] = [];
  const b: string[] = [];
  for (let i = 0; i < n; i++) {
    let rowSum = 0;
    for (let j = 0; j < n; j++) {
      const val = i === j ? n + 1 : (Math.abs(i - j) === 1 ? -1 : 0);
      A.push(String(val));
      rowSum += val * (j + 1);
    }
    b.push(String(rowSum));
  }
  return { A, b };
}

export function createInitialParams(): LabParams {
  const lin3 = makeDefaultLinear(3);
  return {
    pi: { method: 'race', sides: 96, terms: 10000 },
    e: { maxN: 20 },
    integral: { fnId: 1, a: '0', b: '3.14159265', n: 16, race: true },
    derivative: { fnId: 1, x: '1.2', h: '0.05' },
    root: { fnId: 1, a: '3', b: '4', autoZoom: false },
    extremum: { fnId: 0, mode: 1, a: '-2', b: '4' },
    linear: { n: 3, A: lin3.A, b: lin3.b, viewMode: '3d' },
    quadratic: { a: '1', b: '-3', c: '2', viewMode: 'both' },
    matrix: { op: 'multiply', n: 2, exponent: '3', A: makeDefaultMatrix(2, 'A'), B: makeDefaultMatrix(2, 'B'), viewMode: 'geom' },
    base: { number: 'FF', inBase: 16, outBase: 2, letterCase: 1 },
    high: { expression: '(12345678901234567890+98765432109876543210)*3-7' }
  };
}

export interface PresetDef<K extends LabId = LabId> {
  label: string;
  apply: Partial<LabParams[K]>;
}

export const LAB_PRESETS: { [K in LabId]: PresetDef<K>[] } = {
  pi: [
    { label: '双轨竞速基准', apply: { method: 'race', sides: 96, terms: 10000 } },
    { label: '高精度极限', apply: { method: 'race', sides: 1024, terms: 100000 } },
    { label: '经典割圆 6→96', apply: { method: 'circle', sides: 96 } },
    { label: '纯 Leibniz 级数', apply: { method: 'leibniz', terms: 10000 } }
  ],
  e: [
    { label: '前 20 阶全精度', apply: { maxN: 20 } },
    { label: '前 10 阶演示', apply: { maxN: 10 } },
    { label: '前 5 阶粗近似', apply: { maxN: 5 } }
  ],
  integral: [
    { label: 'sin(x) [0, π] 竞速', apply: { fnId: 1, a: '0', b: '3.14159265', n: 16, race: true } },
    { label: 'x² [0, 1] Simpson精确', apply: { fnId: 0, a: '0', b: '1', n: 8, race: true } },
    { label: 'eˣ [708, 709] 防溢出', apply: { fnId: 5, a: '708', b: '709', n: 16, race: false } },
    { label: 'tan 极点拒绝边界', apply: { fnId: 3, a: '1', b: '2', n: 16, race: true } }
  ],
  derivative: [
    { label: 'sin(1.2) 割线逼近', apply: { fnId: 1, x: '1.2', h: '0.05' } },
    { label: 'x² 最优步长 1e-6', apply: { fnId: 0, x: '2', h: '0.000001' } },
    { label: 'ln(x) 邻域越界拒绝', apply: { fnId: 4, x: '0.05', h: '0.1' } },
    { label: '步长相消边界拒绝', apply: { fnId: 0, x: '1e8', h: '1e-12' } }
  ],
  root: [
    { label: 'sin(x) [3, 4] → π', apply: { fnId: 1, a: '3', b: '4', autoZoom: false } },
    { label: '三次多项式 [0, 2]', apply: { fnId: 0, a: '0', b: '2', autoZoom: false } },
    { label: '极大区间 [-1e308,1e308]', apply: { fnId: 1, a: '-1e308', b: '1e308', autoZoom: false } },
    { label: '同号区间拒绝边界', apply: { fnId: 1, a: '1', b: '2', autoZoom: false } }
  ],
  extremum: [
    { label: '(x−1)² 谷值 [-2, 4]', apply: { fnId: 0, mode: 1, a: '-2', b: '4' } },
    { label: '(x−1)⁴ 最大 [-10, 13]', apply: { fnId: 2, mode: 0, a: '-10', b: '13' } },
    { label: '极宽区间最小值', apply: { fnId: 0, mode: 1, a: '-1e100', b: '1e100' } },
    { label: '上溢拒绝边界', apply: { fnId: 2, mode: 0, a: '0', b: '1e80' } }
  ],
  linear: [
    { label: '3D 真实三平面交会', apply: { n: 3, ...makeDefaultLinear(3), viewMode: '3d' } },
    { label: '2D 双线交点基准', apply: { n: 2, ...makeDefaultLinear(2), viewMode: 'elim' } },
    { label: '列悬殊良态平衡', apply: { n: 2, A: ['1', '1e13', '0', '1'], b: ['10000000000001', '1'], viewMode: 'elim' } },
    { label: '奇异方程拒绝边界', apply: { n: 2, A: ['1', '2', '2', '4'], b: ['1', '2'], viewMode: 'elim' } }
  ],
  quadratic: [
    { label: '两实根 (1, -3, 2)', apply: { a: '1', b: '-3', c: '2', viewMode: 'both' } },
    { label: '共轭复根 (1, -2, 5)', apply: { a: '1', b: '-2', c: '5', viewMode: 'both' } },
    { label: '抗相消极端量级', apply: { a: '1e-6', b: '1e8', c: '1e4', viewMode: 'both' } },
    { label: '重根相切 (1, -2, 1)', apply: { a: '1', b: '-2', c: '1', viewMode: 'both' } }
  ],
  matrix: [
    { label: '2D 线性变换基准', apply: { op: 'multiply', n: 2, A: ['2', '1', '0', '2'], B: ['1', '0', '1', '2'], viewMode: 'geom' } },
    { label: '3D 立方体剪切幂', apply: { op: 'power', n: 3, exponent: '3', A: makeDefaultMatrix(3, 'A'), viewMode: 'geom' } },
    { label: '大数抵消零溢出', apply: { op: 'power', n: 2, exponent: '2', A: ['4000000000', '3999999999', '-4000000001', '-4000000000'], viewMode: 'trace' } },
    { label: '64位溢出拒绝边界', apply: { op: 'multiply', n: 2, A: ['9223372036854775807', '0', '0', '0'], B: ['2', '0', '0', '0'], viewMode: 'trace' } }
  ],
  base: [
    { label: 'FF (16 → 2)', apply: { number: 'FF', inBase: 16, outBase: 2, letterCase: 1 } },
    { label: 'LLONG_MIN 极限', apply: { number: '-9223372036854775808', inBase: 10, outBase: 16, letterCase: 1 } },
    { label: '36 进制小写', apply: { number: 'MATH2026', inBase: 36, outBase: 10, letterCase: 2 } },
    { label: '非法字符拒绝', apply: { number: 'G', inBase: 16, outBase: 10, letterCase: 1 } }
  ],
  high: [
    { label: '大数乘减表达式', apply: { expression: '(12345678901234567890+98765432109876543210)*3-7' } },
    { label: '26 位平方 − 1', apply: { expression: '99999999999999999999999999*99999999999999999999999999-1' } },
    { label: '负号嵌套与截断除', apply: { expression: '((1234567890123456789012345*-3)--7)/7' } },
    { label: '除零拒绝边界', apply: { expression: '123456789/0' } }
  ]
};
