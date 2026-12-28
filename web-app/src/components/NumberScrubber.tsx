import * as Slider from '@radix-ui/react-slider';
import { Minus, Plus } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { clamp } from '../utils/format';

interface NumberScrubberProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (next: number) => void;
}

/**
 * Tactile precision integer/discrete scrubber:
 * - Commits LIVE on EVERY valid keystroke (no waiting for Enter/Blur!)
 * - Holds transient partial draft while typing ("", "-", etc.)
 * - Horizontal drag-scrubbing on label (Shift for 4× finer control)
 * - Smooth luminous Radix Slider + ± nudge buttons
 */
export function NumberScrubber({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange
}: NumberScrubberProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const startX = useRef(0);
  const startVal = useRef(value);

  const commit = useCallback(
    (raw: number) => {
      if (!Number.isFinite(raw)) return;
      const snapped =
        step >= 1
          ? Math.round(raw / step) * step
          : Number((Math.round(raw / step) * step).toFixed(6));
      onChange(clamp(snapped, min, max));
    },
    [min, max, step, onChange]
  );

  const handleTextChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '+') return;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      commit(parsed);
    }
  };

  const onPointerDownLabel = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startX.current = e.clientX;
    startVal.current = value;
    setScrubbing(true);
  };

  const onPointerMoveLabel = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!scrubbing) return;
    const dx = e.clientX - startX.current;
    const range = max - min;
    const sensitivity = e.shiftKey ? 0.001 : 0.004;
    commit(startVal.current + dx * range * sensitivity);
  };

  const onPointerUpLabel = () => {
    setScrubbing(false);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`select-none cursor-ew-resize text-[12px] font-medium transition-colors ${
            scrubbing ? 'text-[var(--signal-primary)]' : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
          }`}
          title="左右拖拽可实时微调（按住 Shift 更精细）"
          onPointerDown={onPointerDownLabel}
          onPointerMove={onPointerMoveLabel}
          onPointerUp={onPointerUpLabel}
          onPointerCancel={onPointerUpLabel}
        >
          {label}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={`减少 ${label}`}
            onClick={() => { setDraft(null); commit(value - step); }}
            className="grid h-6 w-6 place-items-center rounded border border-[var(--border)] bg-[var(--surface-input)] text-[var(--ink-2)] hover:border-[var(--signal-primary)]/60 hover:text-[var(--ink)] transition-colors"
          >
            <Minus className="h-3 w-3" />
          </button>
          <input
            type="text"
            inputMode="decimal"
            aria-label={label}
            value={draft ?? `${value}`}
            onChange={(e) => handleTextChange(e.target.value)}
            onBlur={() => {
              if (draft !== null) {
                const parsed = Number(draft.trim());
                if (Number.isFinite(parsed)) commit(parsed);
                setDraft(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setDraft(null);
                commit(value + step);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setDraft(null);
                commit(value - step);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (draft !== null) {
                  const parsed = Number(draft.trim());
                  if (Number.isFinite(parsed)) commit(parsed);
                  setDraft(null);
                }
              }
            }}
            className="mono-num h-6 w-[72px] rounded border border-[var(--border)] bg-[var(--surface-input)] px-1.5 text-center text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
          />
          {unit && <span className="text-[11px] text-[var(--ink-muted)]">{unit}</span>}
          <button
            type="button"
            aria-label={`增加 ${label}`}
            onClick={() => { setDraft(null); commit(value + step); }}
            className="grid h-6 w-6 place-items-center rounded border border-[var(--border)] bg-[var(--surface-input)] text-[var(--ink-2)] hover:border-[var(--signal-primary)]/60 hover:text-[var(--ink)] transition-colors"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>
      <Slider.Root
        value={[clamp(value, min, max)]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => { setDraft(null); commit(v); }}
        className="relative flex h-4 w-full touch-none select-none items-center"
      >
        <Slider.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-[var(--border-strong)]">
          <Slider.Range className="absolute h-full bg-[var(--signal-primary)] shadow-[0_0_8px_var(--signal-primary)]" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={label}
          className="block h-3.5 w-3.5 rounded-full border-2 border-[var(--signal-primary)] bg-[var(--surface)] shadow-[0_0_0_3px_var(--signal-primary-soft),0_2px_8px_rgba(0,0,0,0.4)] hover:scale-115 active:scale-105 transition-transform focus:outline-none"
        />
      </Slider.Root>
    </div>
  );
}
