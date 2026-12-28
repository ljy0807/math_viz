import {
  EXTREMUM_OPTIONS,
  INTEGRAND_OPTIONS,
  LAB_META,
  ZERO_OPTIONS
} from '../data/labs';
import { invokeFields, invokeNative, sampleCurveF64, sampleQuadraticF64 } from './wasmClient';
import type {
  BigBatchResponse,
  ConvergenceSeries,
  CurveData,
  DerivativeBatchResponse,
  EBatchResponse,
  ExtremumBatchResponse,
  IntegralBatchResponse,
  LabId,
  LabParams,
  LinearBatchResponse,
  MatrixBatchResponse,
  PiBatchResponse,
  QuadraticBatchResponse,
  RadixBatchResponse,
  ZeroBatchResponse
} from '../types/math';
import { formatComplex, formatNum } from '../utils/format';

export interface TableSpec {
  headers: string[];
  rows: { frameIndex: number; cells: string[] }[];
}

export interface ComputedLabModel {
  labId: LabId;
  error?: string;
  frameCount: number;
  frameMs: number;
  data: unknown;
  curve?: CurveData;
  convergence?: ConvergenceSeries[];
  table: TableSpec;
  describeFrame: (frameIndex: number) => {
    label: string;
    value: string;
    copyValue: string;
    sub: string;
    tex: string;
    badges: { k: string; v: string; tone?: 'primary' | 'curve' | 'ok' | 'race' | 'err' }[];
  };
  rawPayload: unknown;
}

function makeErrorModel(labId: LabId, message: string, rawPayload: unknown): ComputedLabModel {
  return {
    labId,
    error: message,
    frameCount: 1,
    frameMs: 400,
    data: null,
    table: {
      headers: ['状态', '原生校验说明'],
      rows: [{ frameIndex: 0, cells: ['被拒绝', message] }]
    },
    describeFrame: () => ({
      label: '原生校验 · 未产生伪结果',
      value: '输入被拒绝',
      copyValue: message,
      sub: message,
      tex: '\\text{Status} \\neq 0 \\; (\\text{Rejected by C++})',
      badges: [
        { k: '来源', v: LAB_META[labId].sourceFile, tone: 'err' },
        { k: '保护', v: '零伪结果 / 零降级', tone: 'err' }
      ]
    }),
    rawPayload
  };
}

export function buildLabModel<K extends LabId>(labId: K, allParams: LabParams): ComputedLabModel {
  const src = LAB_META[labId].sourceFile;

  if (labId === 'pi') {
    const p = allParams.pi;
    const res = invokeFields<PiBatchResponse>('pi.batch', [p.sides, p.terms], src, 50);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? 'π 计算失败', res);
    const frameCount =
      p.method === 'circle'
        ? res.inscribed.length
        : p.method === 'leibniz'
          ? res.leibniz.length
          : Math.max(res.inscribed.length, res.leibniz.length);

    const convergence: ConvergenceSeries[] = [];
    if (p.method === 'circle' || p.method === 'race') {
      convergence.push({
        id: 'inscribed',
        label: '割圆术 O(n⁻²)',
        colorVar: '--signal-primary',
        points: res.inscribed.map((f, i) => ({
          x: i,
          xLabel: `${f.n} 边`,
          err: Math.max(f.absError, 1e-16),
          val: f.value
        }))
      });
    }
    if (p.method === 'leibniz' || p.method === 'race') {
      convergence.push({
        id: 'leibniz',
        label: 'Leibniz O(N⁻¹)',
        colorVar: '--signal-curve',
        points: res.leibniz.map((f, i) => ({
          x: i,
          xLabel: `${f.n} 项`,
          err: Math.max(f.absError, 1e-16),
          val: f.value
        }))
      });
    }

    const tableRows =
      p.method === 'circle'
        ? res.inscribed.map((f, i) => ({
            frameIndex: i,
            cells: [String(f.n), formatNum(f.value, 13), formatNum(f.absError, 4)]
          }))
        : p.method === 'leibniz'
          ? res.leibniz.map((f, i) => ({
              frameIndex: i,
              cells: [f.n.toLocaleString('en-US'), formatNum(f.value, 13), formatNum(f.absError, 4)]
            }))
          : Array.from({ length: frameCount }, (_, i) => {
              const c = res.inscribed[Math.min(i, res.inscribed.length - 1)];
              const l = res.leibniz[Math.min(i, res.leibniz.length - 1)];
              return {
                frameIndex: i,
                cells: [
                  `${c.n} / ${l.n}`,
                  formatNum(c.value, 9),
                  formatNum(c.absError, 3),
                  formatNum(l.value, 9),
                  formatNum(l.absError, 3)
                ]
              };
            });

    return {
      labId,
      frameCount,
      frameMs: frameCount > 24 ? 180 : 280,
      data: { response: res, method: p.method },
      convergence,
      table: {
        headers:
          p.method === 'race'
            ? ['割圆 n / 级数 N', '割圆术', '|误差₁|', 'Leibniz', '|误差₂|']
            : [p.method === 'circle' ? '边数 n' : '项数 N', '近似值 π', '绝对误差'],
        rows: tableRows
      },
      describeFrame: (fi) => {
        const idx = Math.max(0, Math.min(fi, frameCount - 1));
        const cf = res.inscribed[Math.min(idx, res.inscribed.length - 1)];
        const lf = res.leibniz[Math.min(idx, res.leibniz.length - 1)];
        if (p.method === 'leibniz') {
          return {
            label: `Leibniz 前 ${lf.n.toLocaleString('en-US')} 项`,
            value: formatNum(lf.value, 10),
            copyValue: String(lf.value),
            sub: `C++ 单趟 Kahan 累加 · 真值 π = ${formatNum(res.exactPi, 14)}`,
            tex: `S_{${lf.n}} = 4\\sum_{k=0}^{${lf.n - 1}}\\frac{(-1)^k}{2k+1} \\approx ${formatNum(lf.value, 9)}`,
            badges: [
              { k: '误差', v: formatNum(lf.absError, 3), tone: 'curve' },
              { k: '阶数', v: 'O(1/N)', tone: 'curve' }
            ]
          };
        }
        return {
          label:
            p.method === 'race'
              ? `竞速 · 割圆 ${cf.n} 边 vs Leibniz ${lf.n} 项`
              : `割圆术 · 内接正 ${cf.n} 边形`,
          value: formatNum(cf.value, 10),
          copyValue: String(cf.value),
          sub:
            p.method === 'race'
              ? `割圆误差 ${formatNum(cf.absError, 3)} vs Leibniz 误差 ${formatNum(lf.absError, 3)}`
              : `半圆心角 θ = π / ${2 * cf.n} · 参考 π = ${formatNum(res.exactPi, 14)}`,
          tex:
            p.method === 'race'
              ? `2(${cf.n})\\sin\\!\\left(\\tfrac{\\pi}{${2 * cf.n}}\\right)=${formatNum(cf.value, 7)} \\quad|\\quad S_{${lf.n}}=${formatNum(lf.value, 7)}`
              : `\\pi_{${cf.n}} = 2(${cf.n})\\sin\\!\\left(\\frac{\\pi}{${2 * cf.n}}\\right) \\approx ${formatNum(cf.value, 9)}`,
          badges: [
            { k: '割圆误差', v: formatNum(cf.absError, 3), tone: 'primary' },
            ...(p.method === 'race' ? [{ k: 'Leibniz 误差', v: formatNum(lf.absError, 3), tone: 'curve' as const }] : []),
            { k: '收敛率', v: 'O(n⁻²)', tone: 'ok' }
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'e') {
    const p = allParams.e;
    const res = invokeFields<EBatchResponse>('e.batch', [p.maxN], src, p.maxN);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? 'e 级数计算失败', res);
    return {
      labId,
      frameCount: res.frames.length,
      frameMs: 240,
      data: res,
      convergence: [
        {
          id: 'e-err',
          label: '|Sₙ − e|',
          colorVar: '--signal-primary',
          points: res.frames.map((f, i) => ({
            x: i,
            xLabel: `n=${f.n}`,
            err: Math.max(f.absError, 1e-16),
            val: f.value
          }))
        }
      ],
      table: {
        headers: ['阶数 n', '新增项 1/n!', '部分和 Sₙ', '绝对误差'],
        rows: res.frames.map((f, i) => ({
          frameIndex: i,
          cells: [String(f.n), formatNum(f.term, 5), formatNum(f.value, 13), formatNum(f.absError, 3)]
        }))
      },
      describeFrame: (fi) => {
        const f = res.frames[Math.max(0, Math.min(fi, res.frames.length - 1))];
        return {
          label: `Taylor 展开前 ${f.n} 阶`,
          value: formatNum(f.value, 12),
          copyValue: String(f.value),
          sub: `本阶新增 1/${f.n}! = ${formatNum(f.term, 5)} · C++ 参考 e = ${formatNum(res.exactE, 14)}`,
          tex: `S_{${f.n}} = S_{${f.n - 1}} + \\frac{1}{${f.n}!} = ${formatNum(f.value, 10)}`,
          badges: [
            { k: '新增项', v: formatNum(f.term, 4), tone: 'curve' },
            { k: '绝对误差', v: formatNum(f.absError, 3), tone: f.absError < 1e-12 ? 'ok' : 'primary' }
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'integral') {
    const p = allParams.integral;
    const res = invokeFields<IntegralBatchResponse>('integral.batch', [p.fnId, p.a.trim(), p.b.trim(), p.n], src);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '定积分计算失败', res);
    const fnMeta = INTEGRAND_OPTIONS[p.fnId] ?? INTEGRAND_OPTIONS[0];
    const curve = sampleCurveF64(0, p.fnId, res.a, res.b, 512);
    const convergence: ConvergenceSeries[] = res.hasExact
      ? [
          {
            id: 'mid',
            label: '中点法 O(h²)',
            colorVar: '--signal-primary',
            points: res.race.map((r, i) => ({
              x: i,
              xLabel: `n=${r.n}`,
              err: Math.max(r.midErr ?? 1e-16, 1e-16),
              val: r.midVal ?? undefined
            }))
          },
          {
            id: 'trap',
            label: '梯形法 O(h²)',
            colorVar: '--signal-curve',
            points: res.race.map((r, i) => ({
              x: i,
              xLabel: `n=${r.n}`,
              err: Math.max(r.trapErr ?? 1e-16, 1e-16),
              val: r.trapVal ?? undefined
            }))
          },
          {
            id: 'simp',
            label: 'Simpson O(h⁴)',
            colorVar: '--signal-ok',
            points: res.race.map((r, i) => ({
              x: i,
              xLabel: `n=${r.n}`,
              err: Math.max(r.simpErr ?? 1e-16, 1e-16),
              val: r.simpVal ?? undefined
            }))
          }
        ]
      : [];

    return {
      labId,
      frameCount: res.race.length,
      frameMs: 420,
      data: { response: res, fnName: fnMeta.label, fnTex: fnMeta.tex, race: p.race },
      curve,
      convergence,
      table: {
        headers: res.hasExact
          ? ['n', '中点法', '|ε_M|', '梯形法', '|ε_T|', 'Simpson', '|ε_S|']
          : ['n', '中点法', '梯形法', 'Simpson'],
        rows: res.race.map((r, i) => ({
          frameIndex: i,
          cells: res.hasExact
            ? [
                String(r.n),
                formatNum(r.midVal, 9),
                formatNum(r.midErr, 2),
                formatNum(r.trapVal, 9),
                formatNum(r.trapErr, 2),
                formatNum(r.simpVal, 9),
                formatNum(r.simpErr, 2)
              ]
            : [String(r.n), formatNum(r.midVal, 9), formatNum(r.trapVal, 9), formatNum(r.simpVal, 9)]
        }))
      },
      describeFrame: (fi) => {
        const r = res.race[Math.max(0, Math.min(fi, res.race.length - 1))];
        const headlineVal = p.race ? (r.simpVal ?? r.midVal) : r.midVal;
        return {
          label: `${p.race ? '三法竞速' : '中点求积'} · n = ${r.n} 等分`,
          value: formatNum(headlineVal, 11),
          copyValue: String(headlineVal ?? ''),
          sub: res.hasExact
            ? `解析真值 ${formatNum(res.exact, 12)} · 中点 ${formatNum(r.midVal, 9)} / 梯形 ${formatNum(r.trapVal, 9)} / Simpson ${formatNum(r.simpVal, 10)}`
            : `区间 [${formatNum(res.a, 6)}, ${formatNum(res.b, 6)}] · Kahan 防溢出求和`,
          tex: `\\int_{${formatNum(res.a, 4)}}^{${formatNum(res.b, 4)}} ${fnMeta.tex}\\,dx \\approx ${formatNum(r.midVal, 7)} \\;\\text{(M)},\\; ${formatNum(r.simpVal, 7)} \\;\\text{(S)}`,
          badges: [
            { k: '中点', v: r.midErr !== null ? formatNum(r.midErr, 2) : formatNum(r.midVal, 6), tone: 'primary' },
            { k: '梯形', v: r.trapErr !== null ? formatNum(r.trapErr, 2) : formatNum(r.trapVal, 6), tone: 'curve' },
            { k: 'Simpson', v: r.simpErr !== null ? formatNum(r.simpErr, 2) : formatNum(r.simpVal, 6), tone: 'ok' }
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'derivative') {
    const p = allParams.derivative;
    const res = invokeFields<DerivativeBatchResponse>('derivative.batch', [p.fnId, p.x.trim(), p.h.trim()], src);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '求导计算失败', res);
    const fnMeta = INTEGRAND_OPTIONS[p.fnId] ?? INTEGRAND_OPTIONS[0];
    const maxH = res.frames[0]?.h ?? res.h;
    const halfSpan = Math.max(maxH * 1.45, Math.min(2.2, Math.max(0.45, Math.abs(res.x) * 0.25 + 0.45)));
    const curve = sampleCurveF64(0, p.fnId, res.x - halfSpan, res.x + halfSpan, 480);

    const convergence: ConvergenceSeries[] =
      res.hasExact && res.errorSweep.length > 0
        ? [
            {
              id: 'sweep',
              label: 'V 型误差 (h: 10⁻¹→10⁻¹¹·⁵)',
              colorVar: '--signal-primary',
              points: res.errorSweep.map((pt, i) => ({
                x: i,
                xLabel: formatNum(pt.h, 2),
                err: Math.max(pt.absError, 1e-16),
                val: pt.value
              }))
            }
          ]
        : [];

    return {
      labId,
      frameCount: res.frames.length,
      frameMs: 260,
      data: { response: res, fnName: fnMeta.label, fnTex: fnMeta.tex, halfSpan },
      curve,
      convergence,
      table: {
        headers: res.hasExact
          ? ['步长 h', 'f(x−h)', 'f(x+h)', '中心差商', '绝对误差']
          : ['步长 h', 'f(x−h)', 'f(x+h)', '中心差商'],
        rows: res.frames.map((f, i) => ({
          frameIndex: i,
          cells: res.hasExact
            ? [formatNum(f.h, 4), formatNum(f.leftValue, 8), formatNum(f.rightValue, 8), formatNum(f.value, 10), formatNum(f.absError, 3)]
            : [formatNum(f.h, 4), formatNum(f.leftValue, 8), formatNum(f.rightValue, 8), formatNum(f.value, 10)]
        }))
      },
      describeFrame: (fi) => {
        const f = res.frames[Math.max(0, Math.min(fi, res.frames.length - 1))];
        return {
          label: `中心差商 · h = ${formatNum(f.h, 4)}`,
          value: formatNum(f.value, 11),
          copyValue: String(f.value),
          sub: res.hasExact
            ? `解析导数 ${formatNum(res.exact, 11)} · 误差 ${formatNum(f.absError, 3)}`
            : `${fnMeta.label} 在 x = ${formatNum(res.x, 7)} 处邻域已校验`,
          tex: `\\frac{f(${formatNum(res.x, 3)}+${formatNum(f.h, 3)})-f(${formatNum(res.x, 3)}-${formatNum(f.h, 3)})}{2(${formatNum(f.h, 3)})} \\approx ${formatNum(f.value, 7)}`,
          badges: [
            { k: '步长 h', v: formatNum(f.h, 3), tone: 'curve' },
            ...(res.hasExact ? [{ k: '误差', v: formatNum(f.absError, 3), tone: 'ok' as const }] : [])
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'root') {
    const p = allParams.root;
    const res = invokeFields<ZeroBatchResponse>('zero.batch', [p.fnId, p.a.trim(), p.b.trim()], src);
    if (res.status !== 0 && res.status !== 4) {
      return makeErrorModel(labId, res.message ?? '零点求解失败', res);
    }
    const fnMeta = ZERO_OPTIONS[p.fnId] ?? ZERO_OPTIONS[0];
    const a = Number(p.a.trim());
    const b = Number(p.b.trim());
    const steps = res.steps.length
      ? res.steps
      : [{ left: a, right: b, mid: res.root, fmid: res.residual, width: b - a }];
    const finiteHuge = !Number.isFinite(b - a) || Math.abs(b - a) > 1e6;
    const plotMin = finiteHuge ? res.root - 6 : a - (b - a) * 0.1;
    const plotMax = finiteHuge ? res.root + 6 : b + (b - a) * 0.1;
    const curve = sampleCurveF64(2, p.fnId, plotMin, plotMax, 480);

    return {
      labId,
      frameCount: steps.length,
      frameMs: steps.length > 24 ? 170 : 280,
      data: { response: res, steps, fnName: fnMeta.label, fnTex: fnMeta.tex, a, b, autoZoom: p.autoZoom, plotMin, plotMax },
      curve,
      convergence: [
        {
          id: 'res',
          label: '|f(mid)| 残差',
          colorVar: '--signal-primary',
          points: steps.map((s, i) => ({
            x: i,
            xLabel: `#${i + 1}`,
            err: Math.max(Math.abs(s.fmid), 1e-16),
            val: s.mid
          }))
        },
        {
          id: 'width',
          label: '区间宽度 b−a',
          colorVar: '--signal-ok',
          points: steps.map((s, i) => ({
            x: i,
            xLabel: `#${i + 1}`,
            err: Math.max(s.width ?? 1e-16, 1e-16)
          }))
        }
      ],
      table: {
        headers: ['步', 'left', 'right', 'mid', 'f(mid)', '宽度'],
        rows: steps.map((s, i) => ({
          frameIndex: i,
          cells: [
            String(i + 1),
            formatNum(s.left, 9),
            formatNum(s.right, 9),
            formatNum(s.mid, 10),
            formatNum(s.fmid, 3),
            formatNum(s.width, 3)
          ]
        }))
      },
      describeFrame: (fi) => {
        const s = steps[Math.max(0, Math.min(fi, steps.length - 1))];
        const isFinal = fi >= steps.length - 1;
        return {
          label: isFinal ? `零点锁定 · 共 ${res.iterations} 次二分` : `二分第 ${fi + 1} / ${steps.length} 步`,
          value: formatNum(isFinal ? res.root : s.mid, 11),
          copyValue: String(isFinal ? res.root : s.mid),
          sub: `区间 [${formatNum(s.left, 7)}, ${formatNum(s.right, 7)}] · 残差 ${formatNum(s.fmid, 3)}`,
          tex: `m_{${fi + 1}} = \\frac{${formatNum(s.left, 5)} + ${formatNum(s.right, 5)}}{2} = ${formatNum(s.mid, 8)}`,
          badges: [
            { k: '|f(mid)|', v: formatNum(Math.abs(s.fmid), 2), tone: 'primary' },
            { k: '宽度', v: formatNum(s.width, 2), tone: 'ok' }
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'extremum') {
    const p = allParams.extremum;
    const res = invokeFields<ExtremumBatchResponse>('extremum.batch', [p.fnId, p.mode, p.a.trim(), p.b.trim()], src);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '极值求解失败', res);
    const fnMeta = EXTREMUM_OPTIONS[p.fnId] ?? EXTREMUM_OPTIONS[0];
    const a = Number(p.a.trim());
    const b = Number(p.b.trim());
    const wide = Math.abs(b - a) > 1e6 || !Number.isFinite(b - a);
    const plotMin = wide ? res.x - 10 : a - (b - a) * 0.08;
    const plotMax = wide ? res.x + 10 : b + (b - a) * 0.08;
    const curve = sampleCurveF64(1, p.fnId, plotMin, plotMax, 420);
    const steps = res.steps.length
      ? res.steps
      : [{ left: a, right: b, x1: res.x, x2: res.x, f1: res.value, f2: res.value, bestX: res.x, bestF: res.value }];

    return {
      labId,
      frameCount: steps.length,
      frameMs: 220,
      data: { response: res, steps, fnName: fnMeta.label, fnTex: fnMeta.tex, a, b, plotMin, plotMax },
      curve,
      convergence: [
        {
          id: 'bracket',
          label: '搜索区间宽度',
          colorVar: '--signal-primary',
          points: steps.map((s, i) => ({
            x: i,
            xLabel: `#${i + 1}`,
            err: Math.max(Math.abs(s.right - s.left), 1e-16)
          }))
        }
      ],
      table: {
        headers: ['步', 'left', 'right', 'x₁', 'x₂', '当前最优 f'],
        rows: steps.map((s, i) => ({
          frameIndex: i,
          cells: [String(i + 1), formatNum(s.left, 6), formatNum(s.right, 6), formatNum(s.x1, 6), formatNum(s.x2, 6), formatNum(s.bestF, 7)]
        }))
      },
      describeFrame: (fi) => {
        const s = steps[Math.max(0, Math.min(fi, steps.length - 1))];
        const isFinal = fi >= steps.length - 1;
        return {
          label: `${p.mode === 1 ? '最小值' : '最大值'} · ${isFinal ? '解析锁定' : `黄金分割步 ${fi + 1}`}`,
          value: formatNum(isFinal ? res.value : s.bestF, 10),
          copyValue: String(isFinal ? res.value : s.bestF),
          sub: `x* = ${formatNum(isFinal ? res.x : s.bestX, 10)} · C++ 解析求值次数 ${res.evaluations}`,
          tex: `${p.mode === 1 ? '\\min' : '\\max'}\\; ${fnMeta.tex} = ${formatNum(isFinal ? res.value : s.bestF, 6)} \\;\\text{at } x=${formatNum(isFinal ? res.x : s.bestX, 6)}`,
          badges: [
            { k: 'x*', v: formatNum(isFinal ? res.x : s.bestX, 6), tone: 'primary' },
            { k: '求值次数', v: String(res.evaluations), tone: 'ok' }
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'linear') {
    const p = allParams.linear;
    const args: (string | number)[] = [p.n, ...p.A.slice(0, p.n * p.n), ...p.b.slice(0, p.n)];
    const res = invokeFields<LinearBatchResponse>('linear.batch', args, src, p.n * p.n);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '线性方程组求解失败', res);
    const steps = res.steps.length
      ? res.steps
      : [{ phase: 'done' as const, pivotCol: -1, pivotRow: -1, targetRow: -1, factor: null, augMatrix: [], partialX: res.x }];

    const phaseZh: Record<string, string> = {
      init: '初始增广矩阵',
      swap: '主元行交换',
      eliminate: '行消元',
      backsub: '回代求解',
      done: '求解完成'
    };

    return {
      labId,
      frameCount: steps.length,
      frameMs: 480,
      data: { response: res, steps, inputA: p.A.slice(0, p.n * p.n).map(Number), inputB: p.b.slice(0, p.n).map(Number), viewMode: p.viewMode },
      table: {
        headers: ['步骤', '阶段', '主元列', '目标行', '消元因子'],
        rows: steps.map((s, i) => ({
          frameIndex: i,
          cells: [
            String(i + 1),
            phaseZh[s.phase] ?? s.phase,
            s.pivotCol >= 0 ? `第 ${s.pivotCol + 1} 列` : '—',
            s.targetRow >= 0 ? `R${s.targetRow + 1}` : '—',
            s.factor !== null && s.phase === 'eliminate' ? formatNum(s.factor, 5) : '—'
          ]
        }))
      },
      describeFrame: (fi) => {
        const s = steps[Math.max(0, Math.min(fi, steps.length - 1))];
        const xStr = res.x.map(v => formatNum(v, 5)).join(', ');
        return {
          label: `${res.n} 阶线性方程组 · ${phaseZh[s.phase] ?? s.phase}`,
          value: `(${xStr})`,
          copyValue: res.x.join(', '),
          sub: `相对残差 ${formatNum(res.relativeResidual, 2)} · 行列式 ${res.hasDeterminant ? formatNum(res.determinant, 7) : '—'}`,
          tex: `\\mathbf{x} = \\begin{bmatrix}${res.x.slice(0, 6).map(v => formatNum(v, 4)).join(' \\\\ ')}\\end{bmatrix}`,
          badges: [
            { k: '相对残差', v: formatNum(res.relativeResidual, 2), tone: 'ok' },
            ...(res.hasDeterminant ? [{ k: 'det(A)', v: formatNum(res.determinant, 4), tone: 'curve' as const }] : [])
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'quadratic') {
    const p = allParams.quadratic;
    const res = invokeFields<QuadraticBatchResponse>('quadratic.batch', [p.a.trim(), p.b.trim(), p.c.trim()], src);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '二次方程求解失败', res);
    const vx = res.vertexFinite && res.vertexX !== null ? res.vertexX : 0;
    const spread =
      res.kind === 2
        ? Math.max(3, Math.abs(res.re1 - res.re2) * 1.15)
        : res.kind === 0
          ? Math.max(3, Math.abs(res.im1) * 1.8)
          : 4;
    const useHuge = !Number.isFinite(spread) || spread > 1e8 || !res.vertexFinite;
    const xmin = useHuge ? -10 : vx - spread;
    const xmax = useHuge ? 10 : vx + spread;
    const curve = !useHuge ? sampleQuadraticF64(res.a, res.b, res.c, xmin, xmax, 420) : undefined;

    const stepsTex = [
      `${formatNum(res.a, 4)}x^2 + (${formatNum(res.b, 4)})x + (${formatNum(res.c, 4)}) = 0`,
      `\\Delta = b^2 - 4ac ${res.discriminantFinite ? `= ${formatNum(res.discriminant, 6)}` : '\\text{ (wide)}'}`,
      res.kind === 2
        ? `q = -\\tfrac{1}{2}(b + \\operatorname{sgn}(b)\\sqrt{\\Delta}),\\; x_1=${formatNum(res.re1, 7)},\\; x_2=${formatNum(res.re2, 7)}`
        : res.kind === 1
          ? `\\Delta = 0 \\implies x_1 = x_2 = ${formatNum(res.re1, 7)}`
          : `\\Delta < 0 \\implies x = ${formatNum(res.re1, 6)} \\pm ${formatNum(Math.abs(res.im1), 6)}i`,
      `\\text{Residual } |P(x_1)| = ${formatNum(res.residual1, 2)},\\; |P(x_2)| = ${formatNum(res.residual2, 2)}`
    ];

    return {
      labId,
      frameCount: 4,
      frameMs: 650,
      data: { response: res, viewMode: p.viewMode, xmin, xmax, canPlotParabola: !useHuge },
      curve,
      table: {
        headers: ['字段', '原生 C++ 返回'],
        rows: [
          { frameIndex: 0, cells: ['根类型', res.kind === 2 ? '两不同实根' : res.kind === 1 ? '重根' : '共轭复根'] },
          { frameIndex: 1, cells: ['判别式 Δ', res.discriminantFinite ? formatNum(res.discriminant, 12) : '超出 double（由 long double 计算）'] },
          { frameIndex: 2, cells: ['根 x₁', formatComplex(res.re1, res.im1, 10)] },
          { frameIndex: 2, cells: ['根 x₂', formatComplex(res.re2, res.im2, 10)] },
          { frameIndex: 3, cells: ['顶点 (h, k)', res.vertexFinite ? `(${formatNum(res.vertexX, 7)}, ${formatNum(res.vertexY, 7)})` : '—'] },
          { frameIndex: 3, cells: ['|P(x₁)| / |P(x₂)|', `${formatNum(res.residual1, 2)} / ${formatNum(res.residual2, 2)}`] }
        ]
      },
      describeFrame: (fi) => {
        const idx = Math.max(0, Math.min(fi, 3));
        const val =
          res.kind === 1
            ? `x = ${formatNum(res.re1, 9)}`
            : `${formatComplex(res.re1, res.im1, 7)}  |  ${formatComplex(res.re2, res.im2, 7)}`;
        return {
          label:
            res.kind === 2
              ? '稳定 q 公式 · 两不同实根'
              : res.kind === 1
                ? '抛物线相切 · 实重根'
                : '共轭复根 · 复平面映射',
          value: val,
          copyValue: val,
          sub: `顶点 ${res.vertexFinite ? `(${formatNum(res.vertexX, 5)}, ${formatNum(res.vertexY, 5)})` : '超量级'} · 残差 ${formatNum(res.residual1, 2)}`,
          tex: stepsTex[idx],
          badges: [
            { k: 'Δ', v: res.discriminantFinite ? formatNum(res.discriminant, 4) : 'long double', tone: 'primary' },
            { k: '残差', v: formatNum(res.residual1, 2), tone: 'ok' }
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'matrix') {
    const p = allParams.matrix;
    const n = p.n;
    const unary = p.op === 'power' || p.op === 'transpose';
    const A = p.A.slice(0, n * n);
    const B = unary ? [] : p.B.slice(0, n * n);
    const args: (string | number)[] = [p.op, n, n, n, n, p.exponent.trim() || '0', ...A, ...B];
    const res = invokeFields<MatrixBatchResponse>('matrix.batch', args, src, n * n);
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '矩阵运算失败', res);
    const steps = res.steps.length
      ? res.steps
      : [{ phase: 'done', row: -1, col: -1, bitIndex: -1, bitValue: 0, detail: '完成', terms: [], snapshot: res.values }];

    return {
      labId,
      frameCount: steps.length,
      frameMs: 420,
      data: { response: res, steps, n, op: p.op, viewMode: p.viewMode, inputA: A, inputB: B },
      table: {
        headers: ['步', '阶段', '位置 / 幂位', '精确十进制细节'],
        rows: steps.map((s, i) => ({
          frameIndex: i,
          cells: [
            String(i + 1),
            s.phase,
            s.row >= 0 ? `(${s.row + 1}, ${s.col + 1})` : s.bitIndex >= 0 ? `bit ${s.bitIndex}` : '—',
            s.terms.length ? s.terms.join(' + ') + (s.detail ? ` = ${s.detail}` : '') : s.detail
          ]
        }))
      },
      describeFrame: (fi) => {
        const s = steps[Math.max(0, Math.min(fi, steps.length - 1))];
        const matrixRows: string[] = [];
        for (let r = 0; r < res.rows; r++) {
          matrixRows.push(res.values.slice(r * res.cols, (r + 1) * res.cols).join(' & '));
        }
        const shortPreview =
          res.rows <= 2
            ? `[ ${res.values.slice(0, 2).join(', ')} ; ${res.values.slice(2, 4).join(', ')} ]`
            : `${res.rows}×${res.cols} 精确整数矩阵`;
        return {
          label: `矩阵 ${p.op} · ${s.phase === 'cell' ? `单元 (${s.row + 1},${s.col + 1})` : `步骤 ${fi + 1}/${steps.length}`}`,
          value: shortPreview,
          copyValue: matrixRows.map(r => r.replace(/ & /g, ', ')).join('\n'),
          sub: `迹 tr = ${res.trace ?? '—'} · 行列式 det ≈ ${res.hasDeterminant ? formatNum(res.determinant, 7) : '—'}`,
          tex: `C = \\begin{bmatrix}${matrixRows.join(' \\\\ ')}\\end{bmatrix}`,
          badges: [
            { k: '阶数', v: `${res.rows}×${res.cols}`, tone: 'curve' },
            ...(res.trace !== null ? [{ k: 'tr', v: res.trace.length > 10 ? res.trace.slice(0, 9) + '…' : res.trace, tone: 'primary' as const }] : []),
            ...(res.hasDeterminant ? [{ k: 'det', v: formatNum(res.determinant, 4), tone: 'ok' as const }] : [])
          ]
        };
      },
      rawPayload: res
    };
  }

  if (labId === 'base') {
    const p = allParams.base;
    const res = invokeFields<RadixBatchResponse>(
      'radix.batch',
      [p.number.trim(), p.inBase, p.outBase, p.letterCase],
      src
    );
    if (res.status !== 0) return makeErrorModel(labId, res.message ?? '进制转换失败', res);
    const total = res.decodeSteps.length + res.encodeSteps.length;

    return {
      labId,
      frameCount: Math.max(1, total),
      frameMs: 320,
      data: res,
      table: {
        headers: ['阶段', '运算', '结果'],
        rows: [
          ...res.decodeSteps.map((d, i) => ({
            frameIndex: i,
            cells: ['按权展开', `'${d.digit}' (${d.digitValue}) × ${res.inBase}^${d.power}`, `十进制 = ${d.runningDec}`]
          })),
          ...res.encodeSteps.map((e, i) => ({
            frameIndex: res.decodeSteps.length + i,
            cells: ['短除取余', `${e.dividend} ÷ ${e.base}`, `商 ${e.quotient} · 余 ${e.remainder} → '${e.digit}'`]
          }))
        ]
      },
      describeFrame: (fi) => {
        const decLen = res.decodeSteps.length;
        const inDecode = fi < decLen;
        const ds = inDecode ? res.decodeSteps[fi] : null;
        const es = !inDecode ? res.encodeSteps[Math.min(fi - decLen, res.encodeSteps.length - 1)] : null;
        return {
          label: `${res.inBase} 进制 → ${res.outBase} 进制 · ${inDecode ? '阶段一按权展开' : '阶段二短除取余'}`,
          value: res.value,
          copyValue: res.value,
          sub: `输入 ${res.input} → 十进制 ${res.decimalValue} → 输出 ${res.value}`,
          tex: inDecode && ds
            ? `\\text{acc} = \\text{acc}\\cdot ${res.inBase} + ${ds.digitValue} = ${ds.runningDec}`
            : es
              ? `${es.dividend} = ${es.quotient} \\times ${es.base} + \\mathbf{${es.remainder}} \\;(\\text{digit } \\mathtt{${es.digit}})`
              : `(${res.input})_{${res.inBase}} = (${res.value})_{${res.outBase}}`,
          badges: [
            { k: '源进制', v: String(res.inBase), tone: 'primary' },
            { k: '目标进制', v: String(res.outBase), tone: 'curve' },
            { k: '字符数', v: String(res.value.length), tone: 'ok' }
          ]
        };
      },
      rawPayload: res
    };
  }

  // high precision
  const p = allParams.high;
  const res = invokeNative<BigBatchResponse>('big.batch', p.expression, src);
  if (res.status !== 0) {
    return makeErrorModel(labId, res.error ?? res.message ?? '高精度表达式无法求值', res);
  }
  const steps = res.steps.length
    ? res.steps
    : [{ step: 1, op: '=', left: '', right: '', result: res.value, valueStackSize: 1, opStackSize: 0 }];

  return {
    labId,
    frameCount: steps.length,
    frameMs: 420,
    data: { response: res, steps, expression: p.expression },
    table: {
      headers: ['步', '算符', '左操作数', '右操作数', '规约结果', '栈深(值/符)'],
      rows: steps.map((s, i) => ({
        frameIndex: i,
        cells: [
          String(s.step),
          s.op,
          s.left.length > 18 ? s.left.slice(0, 18) + '…' : s.left || '—',
          s.right.length > 18 ? s.right.slice(0, 18) + '…' : s.right || '—',
          s.result.length > 22 ? s.result.slice(0, 22) + '…' : s.result,
          `${s.valueStackSize} / ${s.opStackSize}`
        ]
      }))
    },
    describeFrame: (fi) => {
      const s = steps[Math.max(0, Math.min(fi, steps.length - 1))];
      const truncated = res.value.length > 28 ? res.value.slice(0, 26) + '…' : res.value;
      return {
        label: `高精度整数 · ${res.digits} 位 · 规约 ${s.step}/${res.totalSteps}`,
        value: truncated,
        copyValue: res.value,
        sub: `算符 ${s.op} · 值栈深度 ${s.valueStackSize} · 运算符栈深度 ${s.opStackSize}`,
        tex: `\\text{Digits} = ${res.digits},\\; \\text{Step } ${s.step}/${res.totalSteps}: \\; \\mathrm{${s.op}}`,
        badges: [
          { k: '位数', v: String(res.digits), tone: 'primary' },
          { k: '规约步', v: `${res.totalSteps}`, tone: 'curve' },
          { k: '符号', v: res.negative ? '负数' : '非负', tone: 'ok' }
        ]
      };
    },
    rawPayload: res
  };
}
