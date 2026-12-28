import type { PaletteColors } from '../types/math';

export function formatNum(value: number | null | undefined, digits = 8): string {
  if (value === null || value === undefined || typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const clean = Object.is(value, -0) ? 0 : value;
  if (clean === 0) return '0';
  const mag = Math.abs(clean);
  if (mag < 1e-4 || mag >= 1e9) {
    return clean
      .toExponential(Math.max(2, digits - 1))
      .replace(/\.?0+e/, 'e')
      .replace('e+', 'e');
  }
  let text = clean.toPrecision(digits);
  if (text.includes('e')) {
    return text.replace(/\.?0+e/, 'e').replace('e+', 'e');
  }
  text = text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return text === '-0' ? '0' : text;
}

export function formatComplex(re: number, im: number, digits = 8): string {
  if (!Number.isFinite(re) || !Number.isFinite(im)) return '—';
  if (im === 0) return formatNum(re, digits);
  const sign = im < 0 ? ' − ' : ' + ';
  return `${formatNum(re, digits)}${sign}${formatNum(Math.abs(im), digits)}i`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function clamp(val: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, val));
}

export function readPalette(): PaletteColors {
  const s = getComputedStyle(document.documentElement);
  const isPaper = document.documentElement.getAttribute('data-theme') === 'paper';
  const get = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: get('--bg', isPaper ? '#F6F5F0' : '#08090C'),
    bgCanvas: get('--bg-canvas', isPaper ? '#FBFBF8' : '#060709'),
    surface: get('--surface', isPaper ? '#FFFFFF' : '#101217'),
    ink: get('--ink', isPaper ? '#111317' : '#F3F4F6'),
    ink2: get('--ink-2', isPaper ? '#464C5E' : '#A8B0BE'),
    inkMuted: get('--ink-muted', isPaper ? '#5F6678' : '#7C8494'),
    border: get('--border', isPaper ? 'rgba(17,19,23,0.11)' : 'rgba(255,255,255,0.085)'),
    gridMinor: get('--grid-minor', isPaper ? 'rgba(17,19,23,0.05)' : 'rgba(255,255,255,0.045)'),
    gridMajor: get('--grid-major', isPaper ? 'rgba(17,19,23,0.12)' : 'rgba(255,255,255,0.11)'),
    axisLine: get('--axis-line', isPaper ? 'rgba(17,19,23,0.42)' : 'rgba(255,255,255,0.34)'),
    primary: get('--signal-primary', isPaper ? '#D9480F' : '#F5A623'),
    curve: get('--signal-curve', isPaper ? '#1D4ED8' : '#38BDF8'),
    ok: get('--signal-ok', isPaper ? '#0F766E' : '#22C55E'),
    race: get('--signal-race', isPaper ? '#B45309' : '#FB7185'),
    err: get('--signal-err', isPaper ? '#DC2626' : '#F43F5E'),
    isPaper
  };
}

export function groupBigDigits(digits: string): string {
  const neg = digits.startsWith('-');
  const body = neg ? digits.slice(1) : digits;
  const groups: string[] = [];
  for (let i = body.length; i > 0; i -= 4) {
    groups.unshift(body.slice(Math.max(0, i - 4), i));
  }
  return (neg ? '−' : '') + groups.join('\u2009');
}

export function niceTickStep(span: number, targetTicks = 6): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const raw = span / Math.max(2, targetTicks);
  const exp = Math.floor(Math.log10(raw));
  const frac = raw / Math.pow(10, exp);
  let nice = 1;
  if (frac <= 1) nice = 1;
  else if (frac <= 2) nice = 2;
  else if (frac <= 2.5) nice = 2.5;
  else if (frac <= 5) nice = 5;
  else nice = 10;
  return nice * Math.pow(10, exp);
}

export function withAlpha(hexOrRgba: string, alpha: number): string {
  if (hexOrRgba.startsWith('#')) {
    const clean = hexOrRgba.slice(1);
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return hexOrRgba;
}
