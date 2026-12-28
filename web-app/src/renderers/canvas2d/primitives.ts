import type { CurveData, PaletteColors } from '../../types/math';
import { formatNum, niceTickStep, withAlpha } from '../../utils/format';

export interface ViewTransform {
  panX: number; // world-space pan offset or pixel pan
  panY: number;
  zoom: number;
}

export interface HoverPoint {
  px: number;
  py: number;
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
  animPhase: number; // continuous subtle phase for live transitions (0..1 or clock)
  view: ViewTransform;
  hover: HoverPoint | null;
  zen: boolean;
  onCursorReadout?: (text: string | null) => void;
}

export function getSafePlotRegion(w: number, h: number, zen: boolean): PlotRegion {
  const isMobile = w < 640;
  const top = zen ? 58 : 54;
  // Reserve generous bottom clearance so hero readout, transport dock & convergence chart NEVER overlap axes/ticks
  const bottom = isMobile ? 168 : zen ? 132 : 224;
  const left = Math.max(isMobile ? 44 : 62, Math.round(w * 0.062));
  const right = Math.max(left + 180, w - (isMobile ? 18 : zen ? 38 : 34));
  return {
    left,
    right,
    top,
    bottom: Math.max(top + 180, h - bottom),
    width: Math.max(180, right - left),
    height: Math.max(180, h - bottom - top)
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
  ctx.fillStyle = palette.bgCanvas;
  ctx.fillRect(0, 0, w, h);

  // Ultra-subtle architectural blueprint dots
  ctx.fillStyle = palette.isPaper ? 'rgba(17, 19, 23, 0.06)' : 'rgba(255, 255, 255, 0.032)';
  const step = 28;
  for (let x = (w % step) * 0.5; x < w; x += step) {
    for (let y = (h % step) * 0.5; y < h; y += step) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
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
  const mapX = (x: number) => region.left + ((x - xmin) / (xmax - xmin)) * region.width;
  const mapY = (y: number) => region.bottom - ((y - ymin) / (ymax - ymin)) * region.height;
  const invX = (px: number) => xmin + ((px - region.left) / region.width) * (xmax - xmin);
  const invY = (py: number) => ymin + ((region.bottom - py) / region.height) * (ymax - ymin);

  const stepX = niceTickStep(xmax - xmin, Math.max(4, Math.floor(region.width / 110)));
  const stepY = niceTickStep(ymax - ymin, Math.max(4, Math.floor(region.height / 85)));

  ctx.save();
  ctx.font = '500 10.5px "JetBrains Mono", monospace';

  // Vertical grid & x ticks
  const startX = Math.ceil(xmin / stepX) * stepX;
  for (let x = startX; x <= xmax + stepX * 1e-6; x += stepX) {
    const px = mapX(x);
    if (px < region.left - 1 || px > region.right + 1) continue;
    const isZero = Math.abs(x) < stepX * 1e-6;
    ctx.strokeStyle = isZero ? palette.axisLine : palette.gridMinor;
    ctx.lineWidth = isZero ? 1.25 : 1;
    ctx.beginPath();
    ctx.moveTo(px, region.top);
    ctx.lineTo(px, region.bottom);
    ctx.stroke();

    ctx.fillStyle = isZero ? palette.ink : palette.inkMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(formatNum(Math.abs(x) < stepX * 1e-9 ? 0 : x, 5), px, region.bottom + 7);
  }

  // Horizontal grid & y ticks
  const startY = Math.ceil(ymin / stepY) * stepY;
  for (let y = startY; y <= ymax + stepY * 1e-6; y += stepY) {
    const py = mapY(y);
    if (py < region.top - 1 || py > region.bottom + 1) continue;
    const isZero = Math.abs(y) < stepY * 1e-6;
    ctx.strokeStyle = isZero ? palette.axisLine : palette.gridMinor;
    ctx.lineWidth = isZero ? 1.25 : 1;
    ctx.beginPath();
    ctx.moveTo(region.left, py);
    ctx.lineTo(region.right, py);
    ctx.stroke();

    ctx.fillStyle = isZero ? palette.ink : palette.inkMuted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatNum(Math.abs(y) < stepY * 1e-9 ? 0 : y, 5), region.left - 8, py);
  }

  // Crisp optical frame border
  ctx.strokeStyle = palette.gridMajor;
  ctx.lineWidth = 1;
  ctx.strokeRect(region.left, region.top, region.width, region.height);

  // Axis end labels
  ctx.fillStyle = palette.ink2;
  ctx.font = '600 11px "Manrope", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(xLabel, region.right - 4, region.bottom - 6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(yLabel, region.left + 8, region.top + 6);
  ctx.restore();

  return { mapX, mapY, invX, invY };
}

export function drawCurveF64(
  ctx: CanvasRenderingContext2D,
  curve: CurveData | undefined,
  mapX: (x: number) => number,
  mapY: (y: number) => number,
  color: string,
  lineWidth = 2.2
): void {
  if (!curve || curve.count < 2) return;
  const pts = curve.points;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  let pen = false;
  let prevPy = 0;
  for (let i = 0; i < curve.count; i++) {
    const x = pts[i * 2];
    const y = pts[i * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      pen = false;
      continue;
    }
    const px = mapX(x);
    const py = mapY(y);
    if (!Number.isFinite(py) || Math.abs(py) > 20000) {
      pen = false;
      continue;
    }
    // Break stroke across vertical asymptotes (e.g., tan)
    if (pen && Math.abs(py - prevPy) > 1200) {
      pen = false;
    }
    if (!pen) {
      ctx.moveTo(px, py);
      pen = true;
    } else {
      ctx.lineTo(px, py);
    }
    prevPy = py;
  }
  ctx.stroke();
  ctx.restore();
}

export function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  region: PlotRegion,
  hover: HoverPoint | null,
  palette: PaletteColors,
  label: string
): void {
  if (!hover) return;
  if (hover.px < region.left || hover.px > region.right || hover.py < region.top || hover.py > region.bottom) {
    return;
  }
  ctx.save();
  ctx.strokeStyle = withAlpha(palette.ink, palette.isPaper ? 0.25 : 0.28);
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(hover.px, region.top);
  ctx.lineTo(hover.px, region.bottom);
  ctx.moveTo(region.left, hover.py);
  ctx.lineTo(region.right, hover.py);
  ctx.stroke();
  ctx.setLineDash([]);

  // Floating pill readout next to crosshair
  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  const bw = tw + 16;
  const bh = 22;
  let bx = hover.px + 12;
  let by = hover.py - bh - 10;
  if (bx + bw > region.right) bx = hover.px - bw - 12;
  if (by < region.top) by = hover.py + 12;

  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.gridMajor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, bx + 8, by + bh * 0.5 + 0.5);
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
  ctx.font = '500 11px "JetBrains Mono", monospace';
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
  const cy = h * 0.46;
  const r = Math.min(w, h) * 0.085;

  ctx.save();
  ctx.strokeStyle = withAlpha(palette.err, 0.55);
  ctx.fillStyle = withAlpha(palette.err, 0.08);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.err;
  ctx.font = `700 ${Math.round(r * 0.9)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', cx, cy + 2);

  ctx.font = '600 15px "Manrope", sans-serif';
  ctx.fillStyle = palette.ink;
  ctx.fillText('原生 C++ 核心拒绝了当前输入', cx, cy + r + 32);

  ctx.font = '400 13px "Manrope", sans-serif';
  ctx.fillStyle = palette.ink2;
  const maxW = Math.min(w * 0.65, 520);
  const chars = Array.from(message);
  let line = '';
  let row = 0;
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      ctx.fillText(line, cx, cy + r + 60 + row * 22);
      line = ch;
      row++;
    } else {
      line += ch;
    }
  }
  if (line) ctx.fillText(line, cx, cy + r + 60 + row * 22);
  ctx.restore();
}
