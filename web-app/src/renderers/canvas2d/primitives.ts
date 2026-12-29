import type { CurveData, PaletteColors } from '../../types/math';
import { formatNum, niceTickStep, withAlpha } from '../../utils/format';

export interface ViewTransform {
  panX: number;
  panY: number;
  zoom: number;
}

export interface HoverPoint {
  px: number;
  py: number;
}

export interface InteractiveHandle {
  id: string;
  px: number;
  py: number;
  radius: number;
  cursor: 'grab' | 'ew-resize' | 'ns-resize' | 'move';
  label: string;
  onDrag: (px: number, py: number) => void;
}

export interface PlotRegion {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  palette: PaletteColors;
  frameIndex: number;
  frameCount: number;
  animPhase: number;
  clockSec: number;
  view: ViewTransform;
  hover: HoverPoint | null;
  zen: boolean;
  handles?: InteractiveHandle[];
  activeHandleId?: string | null;
  onCursorReadout?: (text: string | null) => void;
}

export function getSafePlotRegion(w: number, h: number, zen: boolean): PlotRegion {
  const isMobile = w < 640;
  const top = zen ? 56 : 50;
  // Clean clearance for oversized bottom-left readout, bottom glowing timeline bar & convergence chart
  const bottom = isMobile ? 168 : zen ? 136 : 226;
  const left = Math.max(isMobile ? 44 : 58, Math.round(w * 0.068));
  const right = Math.max(left + 180, w - (isMobile ? 16 : zen ? 34 : 30));
  return {
    left,
    right,
    top,
    bottom: Math.max(top + 170, h - bottom),
    width: Math.max(180, right - left),
    height: Math.max(170, h - bottom - top)
  };
}

export function applyWorldZoom(
  xmin: number,
  xmax: number,
  ymin: number,
  ymax: number,
  view: ViewTransform,
  region: PlotRegion
): { xmin: number; xmax: number; ymin: number; ymax: number } {
  const z = Math.max(0.15, Math.min(200, view.zoom || 1));
  const cx = (xmin + xmax) * 0.5;
  const cy = (ymin + ymax) * 0.5;
  const spanX = (xmax - xmin) / z;
  const spanY = (ymax - ymin) / z;
  const dx = -(view.panX / Math.max(1, region.width)) * spanX;
  const dy = (view.panY / Math.max(1, region.height)) * spanY;
  return {
    xmin: cx + dx - spanX * 0.5,
    xmax: cx + dx + spanX * 0.5,
    ymin: cy + dy - spanY * 0.5,
    ymax: cy + dy + spanY * 0.5
  };
}

export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, palette: PaletteColors): void {
  if (palette.isPaper) {
    const g = ctx.createRadialGradient(w * 0.45, h * 0.35, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    g.addColorStop(0, '#FFFEFA');
    g.addColorStop(1, '#F1ECE0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(17, 24, 39, 0.05)';
    for (let x = (w % 28) * 0.5; x < w; x += 28) {
      for (let y = (h % 28) * 0.5; y < h; y += 28) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return;
  }

  // Deep-Space Sapphire nebula radial field
  const g = ctx.createRadialGradient(w * 0.48, h * 0.38, 24, w * 0.5, h * 0.48, Math.max(w, h) * 0.82);
  g.addColorStop(0, '#0D2042');
  g.addColorStop(0.45, '#071228');
  g.addColorStop(1, '#040814');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle corner aurora tint
  const gGold = ctx.createRadialGradient(w * 0.86, h * 0.14, 10, w * 0.86, h * 0.14, w * 0.42);
  gGold.addColorStop(0, 'rgba(92, 225, 255, 0.065)');
  gGold.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gGold;
  ctx.fillRect(0, 0, w, h);

  const gRose = ctx.createRadialGradient(w * 0.14, h * 0.82, 10, w * 0.14, h * 0.82, w * 0.42);
  gRose.addColorStop(0, 'rgba(122, 86, 224, 0.075)');
  gRose.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gRose;
  ctx.fillRect(0, 0, w, h);

  // Faint astrolabe outer compass ring
  ctx.save();
  ctx.strokeStyle = 'rgba(164, 208, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.46, Math.min(w, h) * 0.46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([2, 8]);
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.46, Math.min(w, h) * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Deterministic subtle starfield sparkles
  for (let i = 0; i < 64; i++) {
    const sx = ((i * 197.3 + 23) % 1000) / 1000 * w;
    const sy = ((i * 353.7 + 71) % 1000) / 1000 * h;
    const sr = i % 11 === 0 ? 1.35 : 0.75;
    ctx.fillStyle = i % 7 === 0 ? 'rgba(255, 219, 158, 0.28)' : 'rgba(195, 226, 255, 0.22)';
    ctx.fillRect(sx, sy, sr, sr);
  }
  ctx.restore();
}

export function drawGridAndAxes(
  ctx: CanvasRenderingContext2D,
  region: PlotRegion,
  xmin: number,
  xmax: number,
  ymin: number,
  ymax: number,
  palette: PaletteColors,
  xLabel = 'x',
  yLabel = 'y'
): { mapX: (x: number) => number; mapY: (y: number) => number; invX: (px: number) => number; invY: (py: number) => number } {
  const spanX = Math.max(xmax - xmin, 1e-12);
  const spanY = Math.max(ymax - ymin, 1e-12);
  const mapX = (x: number) => region.left + ((x - xmin) / spanX) * region.width;
  const mapY = (y: number) => region.bottom - ((y - ymin) / spanY) * region.height;
  const invX = (px: number) => xmin + ((px - region.left) / region.width) * spanX;
  const invY = (py: number) => ymin + ((region.bottom - py) / region.height) * spanY;

  ctx.save();
  const xStep = niceTickStep(spanX, Math.max(4, Math.floor(region.width / 110)));
  const yStep = niceTickStep(spanY, Math.max(4, Math.floor(region.height / 90)));

  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.gridMinor;
  const xStart = Math.ceil(xmin / xStep) * xStep;
  for (let gx = xStart; gx <= xmax + xStep * 0.001; gx += xStep) {
    const px = Math.round(mapX(gx)) + 0.5;
    if (px < region.left || px > region.right) continue;
    ctx.beginPath();
    ctx.moveTo(px, region.top);
    ctx.lineTo(px, region.bottom);
    ctx.stroke();
  }
  const yStart = Math.ceil(ymin / yStep) * yStep;
  for (let gy = yStart; gy <= ymax + yStep * 0.001; gy += yStep) {
    const py = Math.round(mapY(gy)) + 0.5;
    if (py < region.top || py > region.bottom) continue;
    ctx.beginPath();
    ctx.moveTo(region.left, py);
    ctx.lineTo(region.right, py);
    ctx.stroke();
  }

  ctx.strokeStyle = palette.gridMajor;
  ctx.strokeRect(region.left, region.top, region.width, region.height);

  ctx.strokeStyle = palette.axisLine;
  ctx.lineWidth = 1.3;
  if (ymin <= 0 && ymax >= 0) {
    const y0 = Math.round(mapY(0)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(region.left, y0);
    ctx.lineTo(region.right, y0);
    ctx.stroke();
  }
  if (xmin <= 0 && xmax >= 0) {
    const x0 = Math.round(mapX(0)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x0, region.top);
    ctx.lineTo(x0, region.bottom);
    ctx.stroke();
  }

  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let gx = xStart; gx <= xmax + xStep * 0.001; gx += xStep) {
    const px = mapX(gx);
    if (px < region.left + 8 || px > region.right - 8) continue;
    const clean = Math.abs(gx) < xStep * 1e-9 ? 0 : gx;
    ctx.fillText(formatNum(clean, 5), px, region.bottom + 8);
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let gy = yStart; gy <= ymax + yStep * 0.001; gy += yStep) {
    const py = mapY(gy);
    if (py < region.top + 8 || py > region.bottom - 8) continue;
    const clean = Math.abs(gy) < yStep * 1e-9 ? 0 : gy;
    ctx.fillText(formatNum(clean, 5), region.left - 9, py);
  }

  ctx.fillStyle = palette.ink2;
  ctx.font = '600 11px "Manrope", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(xLabel, region.right - 6, region.bottom - 6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(yLabel, region.left + 8, region.top + 6);
  ctx.restore();

  return { mapX, mapY, invX, invY };
}

/**
 * 3-pass plasma laser beam curve renderer fed directly by C++ WASM linear memory HEAPF64.
 * Dark mode: wide soft aura + vibrant mid-halo + crisp luminous core.
 * Paper mode: crisp archival ink stroke.
 */
export function drawCurveF64(
  ctx: CanvasRenderingContext2D,
  curve: CurveData | undefined,
  mapX: (x: number) => number,
  mapY: (y: number) => number,
  color: string,
  lineWidth = 2.4,
  glow = true
): void {
  if (!curve || curve.count < 2) return;
  const pts = curve.points;
  const tracePath = () => {
    ctx.beginPath();
    let drawing = false;
    for (let i = 0; i < curve.count; i++) {
      const x = pts[i * 2];
      const y = pts[i * 2 + 1];
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        drawing = false;
        continue;
      }
      const px = mapX(x);
      const py = mapY(y);
      if (!Number.isFinite(px) || !Number.isFinite(py) || Math.abs(py) > 20000) {
        drawing = false;
        continue;
      }
      if (!drawing) {
        ctx.moveTo(px, py);
        drawing = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (glow) {
    // Pass 1: wide outer plasma aura
    ctx.strokeStyle = withAlpha(color, 0.14);
    ctx.lineWidth = lineWidth + 8.5;
    tracePath();
    ctx.stroke();
    // Pass 2: vibrant mid-halo
    ctx.strokeStyle = withAlpha(color, 0.34);
    ctx.lineWidth = lineWidth + 3.2;
    tracePath();
    ctx.stroke();
    // Pass 3: crisp luminous core
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.6, lineWidth * 0.85);
    tracePath();
    ctx.stroke();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    tracePath();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGlowingPoint(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  color: string,
  radius: number,
  palette: PaletteColors,
  pulsePhase?: number
): void {
  ctx.save();
  if (!palette.isPaper) {
    const aura = ctx.createRadialGradient(px, py, 0, px, py, radius * 4.8);
    aura.addColorStop(0, withAlpha(color, 0.72));
    aura.addColorStop(0.38, withAlpha(color, 0.24));
    aura.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(px, py, radius * 4.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pulsePhase !== undefined) {
    const ringT = (pulsePhase % 2.0) / 2.0;
    ctx.strokeStyle = withAlpha(color, (1 - ringT) * 0.82);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, py, radius + ringT * 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = palette.isPaper ? color : '#FFFDF5';
  ctx.strokeStyle = color;
  ctx.lineWidth = palette.isPaper ? 2 : 2.5;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawDragHandle(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  label: string,
  color: string,
  palette: PaletteColors,
  active: boolean
): void {
  ctx.save();
  const r = active ? 8.5 : 6.5;
  ctx.fillStyle = withAlpha(color, active ? 0.42 : 0.2);
  ctx.beginPath();
  ctx.arc(px, py, r + 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.isPaper ? '#FFFFFF' : '#08152C';
  ctx.strokeStyle = color;
  ctx.lineWidth = active ? 2.6 : 2;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = '600 10px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  const bx = px - tw * 0.5 - 6;
  const by = py - r - 25;
  ctx.fillStyle = palette.isPaper ? 'rgba(255,255,255,0.94)' : 'rgba(6,15,32,0.90)';
  ctx.strokeStyle = withAlpha(color, 0.68);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, tw + 12, 18, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px, by + 9);
  ctx.restore();
}

export function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  region: PlotRegion,
  hover: HoverPoint | null,
  palette: PaletteColors,
  readoutText: string
): void {
  if (!hover) return;
  if (hover.px < region.left || hover.px > region.right || hover.py < region.top || hover.py > region.bottom) {
    return;
  }
  ctx.save();
  ctx.strokeStyle = withAlpha(palette.curve, 0.34);
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(hover.px, region.top);
  ctx.lineTo(hover.px, region.bottom);
  ctx.moveTo(region.left, hover.py);
  ctx.lineTo(region.right, hover.py);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(readoutText).width;
  const bx = Math.min(region.right - tw - 16, Math.max(region.left + 8, hover.px + 12));
  const by = Math.max(region.top + 8, hover.py - 30);
  ctx.fillStyle = palette.isPaper ? 'rgba(255,255,255,0.94)' : 'rgba(7,16,34,0.92)';
  ctx.strokeStyle = palette.gridMajor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, tw + 14, 22, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(readoutText, bx + 7, by + 11);
  ctx.restore();
}

export function drawStageBadgeText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = 'left'
): void {
  ctx.save();
  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawErrorStage(rc: RenderContext, message: string): void {
  const { ctx, w, h, palette } = rc;
  drawBackground(ctx, w, h, palette);
  const cx = w * 0.5;
  const cy = (h - 140) * 0.5;

  ctx.save();
  const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, 90);
  aura.addColorStop(0, withAlpha(palette.err, 0.25));
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(cx, cy, 90, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = withAlpha(palette.err, 0.65);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(palette.err, 0.28);
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = palette.err;
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', cx, cy + 1);

  ctx.fillStyle = palette.ink;
  ctx.font = '700 16px "Manrope", sans-serif';
  ctx.fillText('C++ 原生边界护栏已拦截', cx, cy + 86);

  ctx.fillStyle = palette.ink2;
  ctx.font = '500 12.5px "Manrope", sans-serif';
  ctx.fillText(message.slice(0, 96), cx, cy + 114);
  ctx.restore();
}
