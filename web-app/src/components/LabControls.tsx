import * as Slider from '@radix-ui/react-slider';
import { RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  EXTREMUM_OPTIONS,
  INTEGRAND_OPTIONS,
  LAB_PRESETS,
  makeDefaultLinear,
  makeDefaultMatrix,
  ZERO_OPTIONS
} from '../data/labs';
import type { ComputedLabModel } from '../engine/modelBuilder';
import type { LabId, LabParams } from '../types/math';
import { clamp } from '../utils/format';
import { NumberScrubber } from './NumberScrubber';

export type UpdateCause = 'live' | 'preset' | 'replay' | 'switch';

interface LabControlsProps {
  labId: LabId;
  params: LabParams;
  model: ComputedLabModel | null;
  frameIndex: number;
  typingHint: boolean;
  onUpdate: <K extends LabId>(id: K, patch: Partial<LabParams[K]>, cause?: UpdateCause) => void;
  onReplay: () => void;
  onSelectFrame: (idx: number) => void;
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-1">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`h-7 flex-1 rounded-md px-2 text-[11.5px] font-semibold transition-colors ${
              active
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-2)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Live floating-point control supporting:
 * - Arbitrary string typing (including scientific notation like 1e-20 to test C++ guards)
 * - Continuous slider (linear or logarithmic scale) for instant 60fps animation driving
 * - Drag scrubbing on the label (Shift for ultra-fine precision)
 */
function LiveFloatScrubber({
  id,
  label,
  value,
  min,
  max,
  step = 0.05,
  logScale = false,
  onChange
}: {
  id?: string;
  label: string;
  value: string;
  min: number;
  max: number;
  step?: number;
  logScale?: boolean;
  onChange: (next: string) => void;
}) {
  const [scrubbing, setScrubbing] = useState(false);
  const startX = useRef(0);
  const startNum = useRef(0);

  const parsed = Number(value.trim());
  const validNum = Number.isFinite(parsed);

  const toSlider = (n: number) => {
    if (logScale) {
      const lo = Math.log10(Math.max(min, 1e-12));
      const hi = Math.log10(Math.max(max, min * 10));
      const cur = Math.log10(clamp(n, min, max));
      return ((cur - lo) / (hi - lo)) * 1000;
    }
    return clamp(n, min, max);
  };

  const fromSlider = (s: number) => {
    if (logScale) {
      const lo = Math.log10(Math.max(min, 1e-12));
      const hi = Math.log10(Math.max(max, min * 10));
      const val = Math.pow(10, lo + (s / 1000) * (hi - lo));
      return Number(val.toExponential(2));
    }
    return Number((Math.round(s / step) * step).toFixed(4));
  };

  const sliderVal = validNum ? toSlider(parsed) : toSlider(logScale ? Math.sqrt(min * max) : (min + max) * 0.5);

  const formatOut = (n: number) => {
    if (logScale && Math.abs(n) < 0.001) return n.toExponential(1).replace('e+', 'e');
    return String(Number(n.toFixed(4)));
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`select-none cursor-ew-resize text-[11.5px] font-medium transition-colors ${
            scrubbing ? 'text-[var(--signal-primary)]' : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
          }`}
          title="左右拖拽数值标签实时联动画面（Shift 更精细）"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            startX.current = e.clientX;
            startNum.current = validNum ? parsed : (logScale ? Math.sqrt(min * max) : 0);
            setScrubbing(true);
          }}
          onPointerMove={(e) => {
            if (!scrubbing) return;
            const dx = e.clientX - startX.current;
            const factor = e.shiftKey ? 0.0015 : 0.005;
            if (logScale) {
              const curLog = Math.log10(Math.max(startNum.current, min));
              const lo = Math.log10(min);
              const hi = Math.log10(max);
              const nextLog = clamp(curLog + dx * (hi - lo) * factor, lo, hi);
              onChange(Math.pow(10, nextLog).toExponential(2).replace('e+', 'e'));
            } else {
              const next = clamp(startNum.current + dx * (max - min) * factor, min, max);
              onChange(formatOut(next));
            }
          }}
          onPointerUp={() => setScrubbing(false)}
          onPointerCancel={() => setScrubbing(false)}
        >
          {label}
        </span>
        <input
          id={id}
          type="text"
          spellCheck={false}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              if (!validNum) return;
              const delta = e.shiftKey ? step * 0.2 : step;
              if (logScale) {
                const mult = e.key === 'ArrowUp' ? 2 : 0.5;
                onChange((parsed * mult).toPrecision(3));
              } else {
                onChange(formatOut(parsed + (e.key === 'ArrowUp' ? delta : -delta)));
              }
            }
          }}
          className="mono-num h-7 w-[92px] rounded-md border border-[var(--border)] bg-[var(--surface-input)] px-2 text-right text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
        />
      </div>
      <Slider.Root
        value={[sliderVal]}
        min={logScale ? 0 : min}
        max={logScale ? 1000 : max}
        step={logScale ? 1 : step}
        onValueChange={([v]) => onChange(formatOut(fromSlider(v)))}
        className="relative flex h-3.5 w-full touch-none select-none items-center"
      >
        <Slider.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-[var(--border-strong)]">
          <Slider.Range className="absolute h-full bg-[var(--signal-primary)] shadow-[0_0_6px_var(--signal-primary)]" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={`${label} 滑块`}
          className="block h-3 w-3 rounded-full border-2 border-[var(--signal-primary)] bg-[var(--surface)] shadow-[0_0_0_3px_var(--signal-primary-soft)] hover:scale-120 transition-transform focus:outline-none"
        />
      </Slider.Root>
    </div>
  );
}

function TextInput({
  id,
  label,
  value,
  onChange,
  multiline = false,
  placeholder = ''
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">{label}</span>
      {multiline ? (
        <textarea
          id={id}
          rows={3}
          spellCheck={false}
          maxLength={4096}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="mono-num w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-2.5 text-[12px] leading-relaxed text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
        />
      ) : (
        <input
          id={id}
          type="text"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="mono-num h-8 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
        />
      )}
    </label>
  );
}

function MatrixGrid({
  label,
  n,
  values,
  cellPrefix,
  onChangeCell
}: {
  label: string;
  n: number;
  values: string[];
  cellPrefix: string;
  onChangeCell: (index: number, next: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] font-medium text-[var(--ink-2)]">
          {label} ({n}×{n})
        </span>
        <span className="text-[10.5px] text-[var(--ink-muted)]">↑↓ 微调 · 实时生效</span>
      </div>
      <div
        className="grid gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-1.5"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: n * n }, (_, i) => (
          <input
            key={i}
            type="text"
            data-cell={`${cellPrefix}-${i}`}
            spellCheck={false}
            aria-label={`${label} 行${Math.floor(i / n) + 1}列${(i % n) + 1}`}
            value={values[i] ?? '0'}
            onChange={(e) => onChangeCell(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const cur = Number((values[i] ?? '0').trim());
                if (!Number.isFinite(cur)) return;
                const step = e.shiftKey ? 0.5 : 1;
                const next = cur + (e.key === 'ArrowUp' ? step : -step);
                onChangeCell(i, String(Number(next.toFixed(4))));
              }
            }}
            className={`mono-num min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1 text-center text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors ${
              n >= 5 ? 'h-7 text-[10px]' : 'h-8 text-[11.5px]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function LabControls({
  labId,
  params,
  model,
  frameIndex,
  typingHint,
  onUpdate,
  onReplay,
  onSelectFrame
}: LabControlsProps) {
  const presets = LAB_PRESETS[labId] as { label: string; apply: Partial<LabParams[LabId]> }[];

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-y-auto p-4 thin-scroll">
      {/* One-click defense presets */}
      <section className="flex flex-col gap-2">
        <h3 className="text-[12px] font-semibold text-[var(--ink)]">答辩预设</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onUpdate(labId, preset.apply as never, 'preset')}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[var(--ink-2)] hover:border-[var(--signal-primary)]/70 hover:text-[var(--ink)] transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {/* Live Reactive Parameter Deck */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onReplay();
        }}
        className="flex flex-col gap-3 border-t border-[var(--border)] pt-3.5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[12px] font-semibold text-[var(--ink)]">参数控制</h3>
          <span className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                typingHint ? 'bg-[var(--signal-primary)]' : 'bg-[var(--signal-ok)] live-dot'
              }`}
            />
            <span>{typingHint ? '输入中…' : '实时联动'}</span>
          </span>
        </div>

        {labId === 'pi' && (
          <>
            <Segmented
              value={params.pi.method}
              onChange={(method) => onUpdate('pi', { method }, 'live')}
              options={[
                { value: 'race', label: '双轨竞速' },
                { value: 'circle', label: '割圆术' },
                { value: 'leibniz', label: 'Leibniz' }
              ]}
            />
            {(params.pi.method === 'circle' || params.pi.method === 'race') && (
              <NumberScrubber
                label="割圆边数 n"
                value={params.pi.sides}
                min={3}
                max={4096}
                step={1}
                onChange={(sides) => onUpdate('pi', { sides }, 'live')}
              />
            )}
            {(params.pi.method === 'leibniz' || params.pi.method === 'race') && (
              <NumberScrubber
                label="Leibniz 项数 N"
                value={params.pi.terms}
                min={10}
                max={200000}
                step={10}
                onChange={(terms) => onUpdate('pi', { terms }, 'live')}
              />
            )}
          </>
        )}

        {labId === 'e' && (
          <NumberScrubber
            label="展开阶数 n"
            value={params.e.maxN}
            min={1}
            max={20}
            step={1}
            onChange={(maxN) => onUpdate('e', { maxN }, 'live')}
          />
        )}

        {labId === 'integral' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">被积函数 f(x)</span>
              <select
                value={params.integral.fnId}
                onChange={(e) => onUpdate('integral', { fnId: Number(e.target.value) }, 'live')}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {INTEGRAND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <LiveFloatScrubber id="input-int-a" label="下界 a" value={params.integral.a} min={-6} max={6} step={0.05} onChange={(a) => onUpdate('integral', { a }, 'live')} />
            <LiveFloatScrubber id="input-int-b" label="上界 b" value={params.integral.b} min={-6} max={6} step={0.05} onChange={(b) => onUpdate('integral', { b }, 'live')} />
            <NumberScrubber
              label="划分数 n"
              value={params.integral.n}
              min={2}
              max={1024}
              step={2}
              onChange={(n) => onUpdate('integral', { n }, 'live')}
            />
            <Segmented
              value={params.integral.race ? 'on' : 'off'}
              onChange={(v) => onUpdate('integral', { race: v === 'on' }, 'live')}
              options={[
                { value: 'on', label: '三法竞速叠加' },
                { value: 'off', label: '纯中点矩形' }
              ]}
            />
          </>
        )}

        {labId === 'derivative' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">目标函数 f(x)</span>
              <select
                value={params.derivative.fnId}
                onChange={(e) => onUpdate('derivative', { fnId: Number(e.target.value) }, 'live')}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {INTEGRAND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <LiveFloatScrubber id="input-der-x" label="求导点 x" value={params.derivative.x} min={-6} max={6} step={0.05} onChange={(x) => onUpdate('derivative', { x }, 'live')} />
            <LiveFloatScrubber id="input-der-h" label="步长 h（对数）" value={params.derivative.h} min={1e-6} max={1.0} logScale onChange={(h) => onUpdate('derivative', { h }, 'live')} />
          </>
        )}

        {labId === 'root' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">目标函数 f(x)</span>
              <select
                value={params.root.fnId}
                onChange={(e) => onUpdate('root', { fnId: Number(e.target.value) }, 'live')}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {ZERO_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <LiveFloatScrubber id="input-root-a" label="左端 a" value={params.root.a} min={-6} max={6} step={0.05} onChange={(a) => onUpdate('root', { a }, 'live')} />
            <LiveFloatScrubber id="input-root-b" label="右端 b" value={params.root.b} min={-6} max={8} step={0.05} onChange={(b) => onUpdate('root', { b }, 'live')} />
            <Segmented
              value={params.root.autoZoom ? 'auto' : 'fixed'}
              onChange={(v) => onUpdate('root', { autoZoom: v === 'auto' }, 'live')}
              options={[
                { value: 'fixed', label: '全局视野' },
                { value: 'auto', label: '自动追踪放大' }
              ]}
            />
          </>
        )}

        {labId === 'extremum' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">示例多项式</span>
              <select
                value={params.extremum.fnId}
                onChange={(e) => onUpdate('extremum', { fnId: Number(e.target.value) }, 'live')}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {EXTREMUM_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <Segmented
              value={params.extremum.mode}
              onChange={(mode) => onUpdate('extremum', { mode }, 'live')}
              options={[
                { value: 1, label: '求最小值' },
                { value: 0, label: '求最大值' }
              ]}
            />
            <LiveFloatScrubber id="input-ext-a" label="左端 a" value={params.extremum.a} min={-8} max={4} step={0.1} onChange={(a) => onUpdate('extremum', { a }, 'live')} />
            <LiveFloatScrubber id="input-ext-b" label="右端 b" value={params.extremum.b} min={-4} max={10} step={0.1} onChange={(b) => onUpdate('extremum', { b }, 'live')} />
          </>
        )}

        {labId === 'linear' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">阶数 n (2–6)</span>
              <select
                value={params.linear.n}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  const def = makeDefaultLinear(n);
                  onUpdate('linear', { n, A: def.A, b: def.b, viewMode: n === 3 ? '3d' : 'elim' }, 'preset');
                }}
                className="mono-num h-7 rounded border border-[var(--border)] bg-[var(--surface-input)] px-2 text-[12px] text-[var(--ink)]"
              >
                {[2, 3, 4, 5, 6].map((k) => (
                  <option key={k} value={k}>{k} 阶</option>
                ))}
              </select>
            </div>
            {(params.linear.n === 2 || params.linear.n === 3) && (
              <Segmented
                value={params.linear.viewMode}
                onChange={(viewMode) => onUpdate('linear', { viewMode }, 'live')}
                options={[
                  { value: '3d', label: params.linear.n === 3 ? '3D 方程平面' : '2D 直线交点' },
                  { value: 'elim', label: '高斯消元过程' }
                ]}
              />
            )}
            <MatrixGrid
              label="系数矩阵 A"
              cellPrefix="linA"
              n={params.linear.n}
              values={params.linear.A}
              onChangeCell={(idx, val) => {
                const next = [...params.linear.A];
                next[idx] = val;
                onUpdate('linear', { A: next }, 'live');
              }}
            />
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">常数向量 b</span>
              <div
                className="grid gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-1.5"
                style={{ gridTemplateColumns: `repeat(${params.linear.n}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: params.linear.n }, (_, i) => (
                  <input
                    key={i}
                    type="text"
                    data-cell={`linB-${i}`}
                    aria-label={`向量 b 第${i + 1}项`}
                    spellCheck={false}
                    value={params.linear.b[i] ?? '0'}
                    onChange={(e) => {
                      const next = [...params.linear.b];
                      next[i] = e.target.value;
                      onUpdate('linear', { b: next }, 'live');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        const cur = Number((params.linear.b[i] ?? '0').trim());
                        if (!Number.isFinite(cur)) return;
                        const next = [...params.linear.b];
                        next[i] = String(Number((cur + (e.key === 'ArrowUp' ? 1 : -1)).toFixed(4)));
                        onUpdate('linear', { b: next }, 'live');
                      }
                    }}
                    className="mono-num h-7 min-w-0 rounded border border-[var(--border)] bg-[var(--surface)] px-1 text-center text-[11px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
                  />
                ))}
              </div>
            </div>
          </>
        )}

        {labId === 'quadratic' && (
          <>
            <LiveFloatScrubber id="input-quad-a" label="二次项 a (≠0)" value={params.quadratic.a} min={-5} max={5} step={0.1} onChange={(a) => onUpdate('quadratic', { a }, 'live')} />
            <LiveFloatScrubber id="input-quad-b" label="一次项 b" value={params.quadratic.b} min={-10} max={10} step={0.1} onChange={(b) => onUpdate('quadratic', { b }, 'live')} />
            <LiveFloatScrubber id="input-quad-c" label="常数项 c" value={params.quadratic.c} min={-10} max={10} step={0.1} onChange={(c) => onUpdate('quadratic', { c }, 'live')} />
            <Segmented
              value={params.quadratic.viewMode}
              onChange={(viewMode) => onUpdate('quadratic', { viewMode }, 'live')}
              options={[
                { value: 'both', label: '双视图' },
                { value: 'parabola', label: '抛物线' },
                { value: 'complex', label: '复平面' }
              ]}
            />
          </>
        )}

        {labId === 'matrix' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-medium text-[var(--ink-2)]">运算</span>
                <select
                  value={params.matrix.op}
                  onChange={(e) => onUpdate('matrix', { op: e.target.value as LabParams['matrix']['op'] }, 'live')}
                  className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2 text-[12px] text-[var(--ink)]"
                >
                  <option value="multiply">乘法 A · B</option>
                  <option value="add">加法 A + B</option>
                  <option value="subtract">减法 A − B</option>
                  <option value="power">幂 Aⁿ</option>
                  <option value="transpose">转置 Aᵀ</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11.5px] font-medium text-[var(--ink-2)]">阶数 (2–6)</span>
                <select
                  value={params.matrix.n}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    onUpdate('matrix', { n, A: makeDefaultMatrix(n, 'A'), B: makeDefaultMatrix(n, 'B'), viewMode: n <= 3 ? 'geom' : 'trace' }, 'preset');
                  }}
                  className="mono-num h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2 text-[12px] text-[var(--ink)]"
                >
                  {[2, 3, 4, 5, 6].map((k) => (
                    <option key={k} value={k}>{k} × {k}</option>
                  ))}
                </select>
              </label>
            </div>
            {params.matrix.op === 'power' && (
              <TextInput id="input-mat-exp" label="幂指数 n (0–10⁹)" value={params.matrix.exponent} onChange={(exponent) => onUpdate('matrix', { exponent }, 'live')} />
            )}
            {params.matrix.n <= 3 && (
              <Segmented
                value={params.matrix.viewMode}
                onChange={(viewMode) => onUpdate('matrix', { viewMode }, 'live')}
                options={[
                  { value: 'geom', label: params.matrix.n === 3 ? '3D 空间变换' : '2D 网格变换' },
                  { value: 'trace', label: '精确求值步骤' }
                ]}
              />
            )}
            <MatrixGrid
              label="矩阵 A"
              cellPrefix="matA"
              n={params.matrix.n}
              values={params.matrix.A}
              onChangeCell={(idx, val) => {
                const next = [...params.matrix.A];
                next[idx] = val;
                onUpdate('matrix', { A: next }, 'live');
              }}
            />
            {params.matrix.op !== 'power' && params.matrix.op !== 'transpose' && (
              <MatrixGrid
                label="矩阵 B"
                cellPrefix="matB"
                n={params.matrix.n}
                values={params.matrix.B}
                onChangeCell={(idx, val) => {
                  const next = [...params.matrix.B];
                  next[idx] = val;
                  onUpdate('matrix', { B: next }, 'live');
                }}
              />
            )}
          </>
        )}

        {labId === 'base' && (
          <>
            <TextInput id="input-base-num" label="待转换数字" value={params.base.number} onChange={(number) => onUpdate('base', { number }, 'live')} />
            <div className="flex flex-col gap-2.5">
              <NumberScrubber label="源进制" value={params.base.inBase} min={2} max={36} step={1} onChange={(inBase) => onUpdate('base', { inBase }, 'live')} />
              <NumberScrubber label="目标进制" value={params.base.outBase} min={2} max={36} step={1} onChange={(outBase) => onUpdate('base', { outBase }, 'live')} />
            </div>
            <Segmented
              value={params.base.letterCase}
              onChange={(letterCase) => onUpdate('base', { letterCase }, 'live')}
              options={[
                { value: 1, label: '大写 A–Z' },
                { value: 2, label: '小写 a–z' }
              ]}
            />
          </>
        )}

        {labId === 'high' && (
          <TextInput
            id="input-high-expr"
            label="高精度整数表达式（≤4096 字符）"
            multiline
            value={params.high.expression}
            placeholder="支持任意长度整数、+ - * /、一元正负号与 () [] {}"
            onChange={(expression) => onUpdate('high', { expression }, 'live')}
          />
        )}

        <button
          id="runButton"
          type="submit"
          className="mt-1 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[12.5px] font-semibold text-[var(--ink)] hover:border-[var(--signal-primary)] hover:text-[var(--signal-primary)] active:scale-[0.985] transition-[border-color,color,transform]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>重播演算过程</span>
        </button>
      </form>

      {/* Interactive step trace table (click any row to jump timeline!) */}
      {model && (
        <section className="flex flex-1 flex-col gap-2 border-t border-[var(--border)] pt-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-[var(--ink)]">过程日志（点击跳帧）</h3>
            <span className="mono-num text-[10.5px] text-[var(--ink-muted)]">{model.table.rows.length} 行</span>
          </div>
          <div className="thin-scroll max-h-[240px] overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)]">
            <table className="mono-num w-full border-collapse text-[10.5px]">
              <thead className="sticky top-0 bg-[var(--surface-elevated)] text-left text-[var(--ink-2)]">
                <tr>
                  {model.table.headers.map((h) => (
                    <th key={h} className="whitespace-nowrap border-b border-[var(--border)] px-2 py-1.5 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {model.table.rows.map((row, idx) => {
                  const active = row.frameIndex === frameIndex;
                  return (
                    <tr
                      key={idx}
                      onClick={() => onSelectFrame(row.frameIndex)}
                      className={`cursor-pointer border-b border-[var(--border)]/50 transition-colors ${
                        active
                          ? 'bg-[var(--signal-primary-soft)] text-[var(--ink)]'
                          : 'text-[var(--ink-2)] hover:bg-[var(--surface-elevated)]/60'
                      }`}
                    >
                      {row.cells.map((cell, ci) => (
                        <td key={ci} className="max-w-[130px] truncate whitespace-nowrap px-2 py-1.5">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
