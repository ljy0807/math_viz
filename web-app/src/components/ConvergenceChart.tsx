import { useMemo, useRef } from 'react';
import type { ConvergenceSeries } from '../types/math';
import { formatNum } from '../utils/format';

interface ConvergenceChartProps {
  series: ConvergenceSeries[];
  frameIndex: number;
  frameCount: number;
  onSelectFrame: (idx: number) => void;
  onCollapse?: () => void;
  title?: string;
}

const SUPERS: Record<string, string> = {
  '-': '⁻',
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹'
};
function formatPow10(exp: number): string {
  return '10' + String(exp).split('').map(c => SUPERS[c] ?? c).join('');
}

export function ConvergenceChart({
  series,
  frameIndex,
  frameCount,
  onSelectFrame,
  onCollapse,
  title = '对数收敛误差 log₁₀|error|'
}: ConvergenceChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = 296;
  const height = 114;
  const pad = { left: 36, right: 10, top: 10, bottom: 19 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const bounds = useMemo(() => {
    let minLog = Infinity;
    let maxLog = -Infinity;
    let maxLen = 1;
    for (const s of series) {
      maxLen = Math.max(maxLen, s.points.length);
      for (const pt of s.points) {
        const lv = Math.log10(Math.max(pt.err, 1e-16));
        if (lv < minLog) minLog = lv;
        if (lv > maxLog) maxLog = lv;
      }
    }
    if (!Number.isFinite(minLog) || !Number.isFinite(maxLog)) {
      minLog = -12;
      maxLog = 0;
    }
    if (maxLog - minLog < 1) {
      maxLog += 0.5;
      minLog -= 0.5;
    }
    return {
      minLog: Math.floor(minLog),
      maxLog: Math.ceil(maxLog),
      maxLen
    };
  }, [series]);

  const mapX = (i: number, len: number) =>
    pad.left + (len <= 1 ? plotW * 0.5 : (i / (len - 1)) * plotW);
  const mapY = (err: number) => {
    const lv = Math.log10(Math.max(err, 1e-16));
    const t = (lv - bounds.minLog) / (bounds.maxLog - bounds.minLog);
    return pad.top + (1 - t) * plotH;
  };

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || frameCount <= 1) return;
    const rect = svgRef.current.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const svgX = xRatio * width;
    const t = Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
    onSelectFrame(Math.round(t * (frameCount - 1)));
  };

  const yTicks = useMemo(() => {
    const span = bounds.maxLog - bounds.minLog;
    const step = span > 10 ? 4 : span > 5 ? 2 : 1;
    const ticks: number[] = [];
    for (let v = bounds.minLog; v <= bounds.maxLog; v += step) ticks.push(v);
    return ticks;
  }, [bounds]);

  const cursorX =
    frameCount <= 1
      ? pad.left + plotW * 0.5
      : pad.left + (Math.min(frameIndex, frameCount - 1) / (frameCount - 1)) * plotW;

  return (
    <div className="hud-panel flex w-[262px] flex-col gap-1 rounded-2xl p-2 2xl:w-[296px]">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="truncate text-[11px] font-semibold text-[var(--ink)]">{title}</span>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[10px] text-[var(--ink-muted)]">点击跳帧</span>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              aria-label="收起误差曲线"
              className="rounded px-1 py-0.5 text-[10px] text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
            >
              收起
            </button>
          )}
        </div>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="h-[108px] w-full cursor-crosshair select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handlePointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) handlePointer(e);
        }}
      >
        {yTicks.map((tick) => {
          const t = (tick - bounds.minLog) / (bounds.maxLog - bounds.minLog);
          const y = pad.top + (1 - t) * plotH;
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--grid-minor)"
                strokeWidth={1}
              />
              <text
                x={pad.left - 5}
                y={y + 3}
                textAnchor="end"
                fill="var(--ink-muted)"
                fontSize={8.5}
                fontFamily="var(--font-mono)"
              >
                {formatPow10(tick)}
              </text>
            </g>
          );
        })}

        {/* Cursor line synced to timeline */}
        <line
          x1={cursorX}
          x2={cursorX}
          y1={pad.top}
          y2={height - pad.bottom}
          stroke="var(--ink-2)"
          strokeOpacity={0.38}
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {series.map((s) => {
          if (!s.points.length) return null;
          const d = s.points
            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(i, s.points.length).toFixed(1)} ${mapY(pt.err).toFixed(1)}`)
            .join(' ');
          const activeIdx = Math.min(frameIndex, s.points.length - 1);
          const activePt = s.points[activeIdx];
          return (
            <g key={s.id}>
              <path
                d={d}
                fill="none"
                stroke={`var(${s.colorVar})`}
                strokeWidth={1.8}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle
                cx={mapX(activeIdx, s.points.length)}
                cy={mapY(activePt.err)}
                r={3.8}
                fill={`var(${s.colorVar})`}
                stroke="var(--surface)"
                strokeWidth={1.5}
              />
            </g>
          );
        })}

        {series[0] && series[0].points.length > 0 && (
          <>
            <text
              x={pad.left}
              y={height - 6}
              fill="var(--ink-muted)"
              fontSize={8.5}
              fontFamily="var(--font-mono)"
            >
              {series[0].points[0].xLabel}
            </text>
            <text
              x={width - pad.right}
              y={height - 6}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize={8.5}
              fontFamily="var(--font-mono)"
            >
              {series[0].points[series[0].points.length - 1].xLabel}
            </text>
          </>
        )}
      </svg>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5">
        {series.map((s) => {
          const active = s.points[Math.min(frameIndex, s.points.length - 1)];
          return (
            <div key={s.id} className="flex items-center gap-1.5 text-[10px] text-[var(--ink-2)]">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: `var(${s.colorVar})` }}
              />
              <span>{s.label}</span>
              {active && (
                <span className="mono-num text-[var(--ink)]">{formatNum(active.err, 2)}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
