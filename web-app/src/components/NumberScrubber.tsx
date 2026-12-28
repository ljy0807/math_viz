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
 * Tactile precision control combining:
 * - label horizontal pointer scrubbing (drag left/right to scrub value)
 * - exact numeric input box with guardrails
 * - Radix Slider with spring-smooth thumb
 * - ± step micro-nudge buttons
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
      const snapped = step >= 1 ? Math.round(raw / step) * step : Number((Math.round(raw / step) * step).toFixed(6));
      onChange(clamp(snapped, min, max));
    },
    [min, max, step, onChange]
  );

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
          className="select-none cursor-ew-resize text-[12px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
          title="左右拖拽可精细调节数值（按住 Shift 更精细）"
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
            onClick={() => commit(value - step)}
            className="grid h-6 w-6 place-items-center rounded border border-[var(--border)] bg-[var(--surface-input)] text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            <Minus className="h-3 w-3" />
          </button>
          <input
            type="text"
            inputMode="decimal"
            aria-label={label}
            value={draft ?? `${value}`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== null) {
                const parsed = Number(draft.trim());
                if (Number.isFinite(parsed)) commit(parsed);
                setDraft(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (draft !== null) {
                  const parsed = Number(draft.trim());
                  if (Number.isFinite(parsed)) commit(parsed);
                  setDraft(null);
                }
              }
            }}
            className="mono-num h-6 w-16 rounded border border-[var(--border)] bg-[var(--surface-input)] px-1.5 text-center text-[12px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
          />
          {unit && <span className="text-[11px] text-[var(--ink-muted)]">{unit}</span>}
          <button
            type="button"
            aria-label={`增加 ${label}`}
            onClick={() => commit(value + step)}
            className="grid h-6 w-6 place-items-center rounded border border-[var(--border)] bg-[var(--surface-input)] text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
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
        onValueChange={([v]) => commit(v)}
        className="relative flex h-4 w-full touch-none select-none items-center"
      >
        <Slider.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-[var(--border-strong)]">
          <Slider.Range className="absolute h-full bg-[var(--signal-primary)]" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={label}
          className="block h-3.5 w-3.5 rounded-full border-2 border-[var(--signal-primary)] bg-[var(--surface)] shadow-md hover:scale-110 transition-transform focus:outline-none"
        />
      </Slider.Root>
    </div>
  );
}
