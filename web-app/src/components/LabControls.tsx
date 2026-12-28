import { Play } from 'lucide-react';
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
import { NumberScrubber } from './NumberScrubber';

interface LabControlsProps {
  labId: LabId;
  params: LabParams;
  model: ComputedLabModel | null;
  frameIndex: number;
  dirty: boolean;
  onUpdate: <K extends LabId>(id: K, patch: Partial<LabParams[K]>, autoRun?: boolean) => void;
  onRun: () => void;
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
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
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

function TextInput({
  label,
  value,
  onChange,
  multiline = false,
  placeholder = ''
}: {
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
  onChangeCell
}: {
  label: string;
  n: number;
  values: string[];
  onChangeCell: (index: number, next: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11.5px] font-medium text-[var(--ink-2)]">
        {label} ({n}×{n})
      </span>
      <div
        className="grid gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-1.5"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: n * n }, (_, i) => (
          <input
            key={i}
            type="text"
            spellCheck={false}
            aria-label={`${label} 行${Math.floor(i / n) + 1}列${(i % n) + 1}`}
            value={values[i] ?? '0'}
            onChange={(e) => onChangeCell(i, e.target.value)}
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
  dirty,
  onUpdate,
  onRun,
  onSelectFrame
}: LabControlsProps) {
  const presets = LAB_PRESETS[labId] as { label: string; apply: Partial<LabParams[LabId]> }[];

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 thin-scroll">
      {/* One-click defense presets */}
      <section className="flex flex-col gap-2">
        <h3 className="text-[12px] font-semibold text-[var(--ink)]">答辩预设</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onUpdate(labId, preset.apply as never, true)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[var(--ink-2)] hover:border-[var(--signal-primary)]/60 hover:text-[var(--ink)] transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {/* Parameter deck */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRun();
        }}
        className="flex flex-col gap-3 border-t border-[var(--border)] pt-3.5"
      >
        <h3 className="text-[12px] font-semibold text-[var(--ink)]">参数控制</h3>

        {labId === 'pi' && (
          <>
            <Segmented
              value={params.pi.method}
              onChange={(method) => onUpdate('pi', { method }, true)}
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
                onChange={(sides) => onUpdate('pi', { sides }, true)}
              />
            )}
            {(params.pi.method === 'leibniz' || params.pi.method === 'race') && (
              <NumberScrubber
                label="Leibniz 项数 N"
                value={params.pi.terms}
                min={10}
                max={200000}
                step={10}
                onChange={(terms) => onUpdate('pi', { terms }, true)}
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
            onChange={(maxN) => onUpdate('e', { maxN }, true)}
          />
        )}

        {labId === 'integral' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">被积函数 f(x)</span>
              <select
                value={params.integral.fnId}
                onChange={(e) => onUpdate('integral', { fnId: Number(e.target.value) }, true)}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {INTEGRAND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <TextInput label="下界 a" value={params.integral.a} onChange={(a) => onUpdate('integral', { a })} />
              <TextInput label="上界 b" value={params.integral.b} onChange={(b) => onUpdate('integral', { b })} />
            </div>
            <NumberScrubber
              label="划分数 n"
              value={params.integral.n}
              min={2}
              max={1024}
              step={2}
              onChange={(n) => onUpdate('integral', { n }, true)}
            />
            <Segmented
              value={params.integral.race ? 'on' : 'off'}
              onChange={(v) => onUpdate('integral', { race: v === 'on' }, true)}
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
                onChange={(e) => onUpdate('derivative', { fnId: Number(e.target.value) }, true)}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {INTEGRAND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <TextInput label="求导点 x" value={params.derivative.x} onChange={(x) => onUpdate('derivative', { x })} />
              <TextInput label="步长 h" value={params.derivative.h} onChange={(h) => onUpdate('derivative', { h })} />
            </div>
          </>
        )}

        {labId === 'root' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-medium text-[var(--ink-2)]">目标函数 f(x)</span>
              <select
                value={params.root.fnId}
                onChange={(e) => onUpdate('root', { fnId: Number(e.target.value) }, true)}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {ZERO_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <TextInput label="左端 a" value={params.root.a} onChange={(a) => onUpdate('root', { a })} />
              <TextInput label="右端 b" value={params.root.b} onChange={(b) => onUpdate('root', { b })} />
            </div>
            <Segmented
              value={params.root.autoZoom ? 'auto' : 'fixed'}
              onChange={(v) => onUpdate('root', { autoZoom: v === 'auto' }, true)}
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
                onChange={(e) => onUpdate('extremum', { fnId: Number(e.target.value) }, true)}
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2.5 text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none"
              >
                {EXTREMUM_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <Segmented
              value={params.extremum.mode}
              onChange={(mode) => onUpdate('extremum', { mode }, true)}
              options={[
                { value: 1, label: '求最小值' },
                { value: 0, label: '求最大值' }
              ]}
            />
            <div className="grid grid-cols-2 gap-2">
              <TextInput label="左端 a" value={params.extremum.a} onChange={(a) => onUpdate('extremum', { a })} />
              <TextInput label="右端 b" value={params.extremum.b} onChange={(b) => onUpdate('extremum', { b })} />
            </div>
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
                  onUpdate('linear', { n, A: def.A, b: def.b, viewMode: n === 3 ? '3d' : 'elim' }, true);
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
                onChange={(viewMode) => onUpdate('linear', { viewMode }, true)}
                options={[
                  { value: '3d', label: params.linear.n === 3 ? '3D 方程平面' : '2D 直线交点' },
                  { value: 'elim', label: '高斯消元过程' }
                ]}
              />
            )}
            <MatrixGrid
              label="系数矩阵 A"
              n={params.linear.n}
              values={params.linear.A}
              onChangeCell={(idx, val) => {
                const next = [...params.linear.A];
                next[idx] = val;
                onUpdate('linear', { A: next });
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
                    spellCheck={false}
                    value={params.linear.b[i] ?? '0'}
                    onChange={(e) => {
                      const next = [...params.linear.b];
                      next[i] = e.target.value;
                      onUpdate('linear', { b: next });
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
            <div className="grid grid-cols-3 gap-1.5">
              <TextInput label="a (≠0)" value={params.quadratic.a} onChange={(a) => onUpdate('quadratic', { a })} />
              <TextInput label="b" value={params.quadratic.b} onChange={(b) => onUpdate('quadratic', { b })} />
              <TextInput label="c" value={params.quadratic.c} onChange={(c) => onUpdate('quadratic', { c })} />
            </div>
            <Segmented
              value={params.quadratic.viewMode}
              onChange={(viewMode) => onUpdate('quadratic', { viewMode }, true)}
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
                  onChange={(e) => onUpdate('matrix', { op: e.target.value as LabParams['matrix']['op'] }, true)}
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
                    onUpdate('matrix', { n, A: makeDefaultMatrix(n, 'A'), B: makeDefaultMatrix(n, 'B'), viewMode: n <= 3 ? 'geom' : 'trace' }, true);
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
              <TextInput label="幂指数 n (0–10⁹)" value={params.matrix.exponent} onChange={(exponent) => onUpdate('matrix', { exponent })} />
            )}
            {params.matrix.n <= 3 && (
              <Segmented
                value={params.matrix.viewMode}
                onChange={(viewMode) => onUpdate('matrix', { viewMode }, true)}
                options={[
                  { value: 'geom', label: params.matrix.n === 3 ? '3D 空间变换' : '2D 网格变换' },
                  { value: 'trace', label: '精确求值步骤' }
                ]}
              />
            )}
            <MatrixGrid
              label="矩阵 A"
              n={params.matrix.n}
              values={params.matrix.A}
              onChangeCell={(idx, val) => {
                const next = [...params.matrix.A];
                next[idx] = val;
                onUpdate('matrix', { A: next });
              }}
            />
            {params.matrix.op !== 'power' && params.matrix.op !== 'transpose' && (
              <MatrixGrid
                label="矩阵 B"
                n={params.matrix.n}
                values={params.matrix.B}
                onChangeCell={(idx, val) => {
                  const next = [...params.matrix.B];
                  next[idx] = val;
                  onUpdate('matrix', { B: next });
                }}
              />
            )}
          </>
        )}

        {labId === 'base' && (
          <>
            <TextInput label="待转换数字" value={params.base.number} onChange={(number) => onUpdate('base', { number })} />
            <div className="grid grid-cols-2 gap-2">
              <NumberScrubber label="源进制" value={params.base.inBase} min={2} max={36} step={1} onChange={(inBase) => onUpdate('base', { inBase }, true)} />
              <NumberScrubber label="目标进制" value={params.base.outBase} min={2} max={36} step={1} onChange={(outBase) => onUpdate('base', { outBase }, true)} />
            </div>
            <Segmented
              value={params.base.letterCase}
              onChange={(letterCase) => onUpdate('base', { letterCase }, true)}
              options={[
                { value: 1, label: '大写 A–Z' },
                { value: 2, label: '小写 a–z' }
              ]}
            />
          </>
        )}

        {labId === 'high' && (
          <TextInput
            label="高精度整数表达式（≤4096 字符）"
            multiline
            value={params.high.expression}
            placeholder="支持任意长度整数、+ - * /、一元正负号与 () [] {}"
            onChange={(expression) => onUpdate('high', { expression })}
          />
        )}

        <button
          id="runButton"
          type="submit"
          className="mt-1 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[var(--signal-primary)] text-[13px] font-bold text-[var(--signal-primary-ink)] hover:brightness-105 active:scale-[0.99] transition-transform"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>{dirty ? '应用参数并重算' : '执行 C++ 演算'}</span>
        </button>
      </form>

      {/* Interactive step trace table (click any row to jump timeline!) */}
      {model && (
        <section className="flex flex-1 flex-col gap-2 border-t border-[var(--border)] pt-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-[var(--ink)]">过程日志（点击跳帧）</h3>
            <span className="mono-num text-[10.5px] text-[var(--ink-muted)]">{model.table.rows.length} 行</span>
          </div>
          <div className="thin-scroll max-h-[260px] overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)]">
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
