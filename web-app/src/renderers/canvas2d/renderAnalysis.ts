import type {
  CurveData,
  DerivativeBatchResponse,
  ExtremumBatchResponse,
  IntegralBatchResponse,
  ZeroBatchResponse,
  ZeroStep
} from '../../types/math';
import { clamp, formatNum, withAlpha } from '../../utils/format';
import {
  applyWorldZoom,
  drawBackground,
  drawCrosshair,
  drawCurveF64,
  drawDragHandle,
  drawGlowingPoint,
  drawGridAndAxes,
  drawStageBadgeText,
  getSafePlotRegion,
  type RenderContext
} from './primitives';

const TAU = Math.PI * 2;

export interface AnalysisDragCallbacks {
  onIntegralBounds?: (a: number, b: number) => void;
  onDerivativePoint?: (x: number, h?: number) => void;
}

/**
 * Sample curve Y value near x via linear interpolation of the real C++ HEAPF64 buffer.
 */
function sampleCurveAt(curve: CurveData | undefined, targetX: number): number | null {
  if (!curve || curve.count < 2) return null;
  const pts = curve.points;
  const n = curve.count;
  const x0 = pts[0];
  const x1 = pts[(n - 1) * 2];
  if (Math.abs(x1 - x0) < 1e-12) return null;
  const u = clamp((targetX - x0) / (x1 - x0), 0, 1);
  const fIdx = u * (n - 1);
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(n - 1, i0 + 1);
  const t = fIdx - i0;
  const y0 = pts[i0 * 2 + 1];
  const y1 = pts[i1 * 2 + 1];
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) return null;
  return y0 + (y1 - y0) * t;
}

export function drawIntegral(
  rc: RenderContext,
  data: { response: IntegralBatchResponse; fnName: string; race: boolean },
  curve?: CurveData,
  onDrag?: (patch: { a?: string; b?: string }) => void
): void {
  const { ctx, w, h, palette, frameIndex, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const region = getSafePlotRegion(w, h, rc.zen);
  const res = data.response;
  const raceItem = res.race[Math.min(frameIndex, res.race.length - 1)];
  const slices = raceItem.slices;

  let ymin = 0;
  let ymax = 0;
  if (curve && curve.count > 0) {
    for (let i = 0; i < curve.count; i++) {
      const y = curve.points[i * 2 + 1];
      if (!Number.isFinite(y)) continue;
      if (y < ymin) ymin = y;
      if (y > ymax) ymax = y;
    }
  }
  for (const s of slices) {
    if (s.y !== null && Number.isFinite(s.y)) {
      ymin = Math.min(ymin, s.y);
      ymax = Math.max(ymax, s.y);
    }
  }
  if (ymax - ymin < 1e-6) {
    ymax += 1;
    ymin -= 1;
  }
  const padY = (ymax - ymin) * 0.14;
  const padX = (res.b - res.a) * 0.08;
  const world = applyWorldZoom(res.a - padX, res.b + padX, ymin - padY, ymax + padY, view, region);
  const { mapX, mapY, invX } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', data.fnName);

  const yZero = mapY(0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.left, region.top, region.width, region.height);
  ctx.clip();

  // Gradient luminous Riemann columns from C++ slices
  let hoveredSlice: { x: number; w: number; y: number } | null = null;
  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    if (s.x === null || s.w === null || s.y === null) continue;
    const x0 = mapX(s.x - s.w * 0.5);
    const x1 = mapX(s.x + s.w * 0.5);
    const py = mapY(s.y);
    const top = Math.min(py, yZero);
    const rectH = Math.max(1, Math.abs(yZero - py));
    const isHovered = hover && hover.px >= x0 && hover.px <= x1;
    if (isHovered) hoveredSlice = { x: s.x, w: s.w, y: s.y };

    const col = s.y >= 0 ? palette.primary : palette.race;
    const grad = ctx.createLinearGradient(0, s.y >= 0 ? top : yZero, 0, s.y >= 0 ? yZero : top + rectH);
    grad.addColorStop(0, withAlpha(col, isHovered ? 0.46 : palette.isPaper ? 0.24 : 0.30));
    grad.addColorStop(1, withAlpha(col, isHovered ? 0.14 : 0.04));
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 0.5, top, Math.max(0.8, x1 - x0 - 1), rectH);
    ctx.strokeStyle = withAlpha(col, isHovered ? 0.95 : 0.62);
    ctx.lineWidth = isHovered ? 1.6 : 0.9;
    ctx.strokeRect(x0 + 0.5, top, Math.max(0.8, x1 - x0 - 1), rectH);
  }

  // Trapezoid chord overlay & Simpson quadratic parabolic arches in race mode
  if (data.race && curve && curve.count >= 3) {
    const k = Math.max(2, Math.min(raceItem.n, 32));
    // Trapezoid dashed chords (cyan)
    ctx.strokeStyle = withAlpha(palette.curve, 0.85);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i <= k; i++) {
      const tx = res.a + ((res.b - res.a) * i) / k;
      const ty = sampleCurveAt(curve, tx);
      if (ty === null) continue;
      if (i === 0) ctx.moveTo(mapX(tx), mapY(ty));
      else ctx.lineTo(mapX(tx), mapY(ty));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Simpson parabolic arches (emerald) over pairs of subintervals
    const pairs = Math.max(1, Math.min(Math.floor(k / 2), 16));
    ctx.strokeStyle = withAlpha(palette.ok, 0.85);
    ctx.lineWidth = 1.5;
    for (let p = 0; p < pairs; p++) {
      const xa = res.a + ((res.b - res.a) * p) / pairs;
      const xb = res.a + ((res.b - res.a) * (p + 1)) / pairs;
      const xm = (xa + xb) * 0.5;
      const ya = sampleCurveAt(curve, xa);
      const ym = sampleCurveAt(curve, xm);
      const yb = sampleCurveAt(curve, xb);
      if (ya === null || ym === null || yb === null) continue;
      ctx.beginPath();
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const x = xa + (xb - xa) * u;
        // Exact Lagrange quadratic passing through (xa,ya), (xm,ym), (xb,yb)
        const L0 = ((x - xm) * (x - xb)) / ((xa - xm) * (xa - xb));
        const L1 = ((x - xa) * (x - xb)) / ((xm - xa) * (xm - xb));
        const L2 = ((x - xa) * (x - xm)) / ((xb - xa) * (xb - xm));
        const y = ya * L0 + ym * L1 + yb * L2;
        if (s === 0) ctx.moveTo(mapX(x), mapY(y));
        else ctx.lineTo(mapX(x), mapY(y));
      }
      ctx.stroke();
    }
  }

  // Luminous exact curve from C++ HEAPF64
  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.4, !palette.isPaper);

  // Laser vertical gate lines at a & b
  [res.a, res.b].forEach((val, idx) => {
    const gx = mapX(val);
    ctx.strokeStyle = withAlpha(idx === 0 ? palette.curve : palette.primary, 0.58);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, region.top);
    ctx.lineTo(gx, region.bottom);
    ctx.stroke();
  });

  ctx.restore();

  // Register interactive draggable handles for a and b
  if (rc.handles && onDrag) {
    const hy = clamp(yZero, region.top + 36, region.bottom - 20);
    const pax = mapX(res.a);
    const pbx = mapX(res.b);
    rc.handles.push({
      id: 'int-a',
      px: pax,
      py: hy,
      radius: 16,
      cursor: 'ew-resize',
      label: `a=${formatNum(res.a, 3)}`,
      onDrag: (px) => {
        const next = Math.min(res.b - 0.1, Number(invX(px).toFixed(3)));
        if (Number.isFinite(next)) onDrag({ a: String(next) });
      }
    });
    rc.handles.push({
      id: 'int-b',
      px: pbx,
      py: hy,
      radius: 16,
      cursor: 'ew-resize',
      label: `b=${formatNum(res.b, 3)}`,
      onDrag: (px) => {
        const next = Math.max(res.a + 0.1, Number(invX(px).toFixed(3)));
        if (Number.isFinite(next)) onDrag({ b: String(next) });
      }
    });
    drawDragHandle(ctx, pax, hy, `a=${formatNum(res.a, 3)}`, palette.curve, palette, rc.activeHandleId === 'int-a');
    drawDragHandle(ctx, pbx, hy, `b=${formatNum(res.b, 3)}`, palette.primary, palette, rc.activeHandleId === 'int-b');
  }

  drawStageBadgeText(
    ctx,
    `n=${raceItem.n}  中点 ${formatNum(raceItem.midVal, 8)}  梯形 ${formatNum(raceItem.trapVal, 8)}  Simpson ${formatNum(raceItem.simpVal, 9)}`,
    region.left,
    region.top - 22,
    palette.primary
  );

  void clockSec;
  if (hover && !rc.activeHandleId) {
    const label = hoveredSlice
      ? `x_mid=${formatNum(hoveredSlice.x, 5)}  f=${formatNum(hoveredSlice.y, 5)}  area=${formatNum(hoveredSlice.y * hoveredSlice.w, 5)}`
      : `x=${formatNum(invX(hover.px), 5)} · 拖动 a/b 端点实时改区间`;
    drawCrosshair(ctx, region, hover, palette, label);
  }
}

export function drawDerivative(
  rc: RenderContext,
  data: { response: DerivativeBatchResponse; fnName: string; halfSpan: number },
  curve?: CurveData,
  onDrag?: (patch: { x?: string; h?: string }) => void
): void {
  const { ctx, w, h, palette, frameIndex, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const region = getSafePlotRegion(w, h, rc.zen);
  const res = data.response;
  const f = res.frames[Math.min(frameIndex, res.frames.length - 1)];

  const xmin0 = res.x - data.halfSpan;
  const xmax0 = res.x + data.halfSpan;
  let ymin = Math.min(res.centerValue, f.leftValue, f.rightValue);
  let ymax = Math.max(res.centerValue, f.leftValue, f.rightValue);
  if (curve && curve.count > 0) {
    for (let i = 0; i < curve.count; i++) {
      const y = curve.points[i * 2 + 1];
      if (!Number.isFinite(y)) continue;
      if (y < ymin) ymin = y;
      if (y > ymax) ymax = y;
    }
  }
  if (ymax - ymin < 1e-6) {
    ymax += 1;
    ymin -= 1;
  }
  const padY = (ymax - ymin) * 0.16;
  const world = applyWorldZoom(xmin0, xmax0, ymin - padY, ymax + padY, view, region);
  const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', data.fnName);

  ctx.save();
  ctx.beginPath();
  ctx.rect(region.left, region.top, region.width, region.height);
  ctx.clip();

  if (res.hasExact && res.exact !== null) {
    const lx = world.xmin;
    const rx = world.xmax;
    const ly = res.centerValue + res.exact * (lx - res.x);
    const ry = res.centerValue + res.exact * (rx - res.x);
    ctx.strokeStyle = withAlpha(palette.ok, 0.85);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(mapX(lx), mapY(ly));
    ctx.lineTo(mapX(rx), mapY(ry));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Translucent glass Δx / Δy slope triangle
  const pxL = mapX(f.leftPoint);
  const pyL = mapY(f.leftValue);
  const pxR = mapX(f.rightPoint);
  const pyR = mapY(f.rightValue);
  const triGrad = ctx.createLinearGradient(pxL, pyL, pxR, pyR);
  triGrad.addColorStop(0, withAlpha(palette.curve, 0.16));
  triGrad.addColorStop(1, withAlpha(palette.primary, 0.12));
  ctx.fillStyle = triGrad;
  ctx.beginPath();
  ctx.moveTo(pxL, pyL);
  ctx.lineTo(pxR, pyL);
  ctx.lineTo(pxR, pyR);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(palette.curve, 0.65);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Golden glowing secant beam
  const extL = world.xmin;
  const extR = world.xmax;
  if (!palette.isPaper) {
    ctx.strokeStyle = withAlpha(palette.primary, 0.25);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(mapX(extL), mapY(res.centerValue + f.value * (extL - res.x)));
    ctx.lineTo(mapX(extR), mapY(res.centerValue + f.value * (extR - res.x)));
    ctx.stroke();
  }
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(mapX(extL), mapY(res.centerValue + f.value * (extL - res.x)));
  ctx.lineTo(mapX(extR), mapY(res.centerValue + f.value * (extR - res.x)));
  ctx.stroke();

  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.4, !palette.isPaper);

  drawGlowingPoint(ctx, pxL, pyL, palette.curve, 4.4, palette);
  drawGlowingPoint(ctx, pxR, pyR, palette.curve, 4.4, palette);
  drawGlowingPoint(ctx, mapX(res.x), mapY(res.centerValue), palette.primary, 5.4, palette, clockSec);

  ctx.restore();

  if (rc.handles && onDrag) {
    const cx = mapX(res.x);
    const cy = mapY(res.centerValue);
    rc.handles.push({
      id: 'der-x',
      px: cx,
      py: cy,
      radius: 16,
      cursor: 'ew-resize',
      label: `x=${formatNum(res.x, 3)}`,
      onDrag: (px) => {
        const next = Number(invX(px).toFixed(3));
        if (Number.isFinite(next)) onDrag({ x: String(next) });
      }
    });
    drawDragHandle(ctx, cx, cy, `x=${formatNum(res.x, 3)}`, palette.primary, palette, rc.activeHandleId === 'der-x');
  }

  drawStageBadgeText(
    ctx,
    `割线收束 h=${formatNum(f.h, 4)}  差商=${formatNum(f.value, 9)}${res.hasExact ? `  真值=${formatNum(res.exact, 9)}` : ''}`,
    region.left,
    region.top - 22,
    palette.primary
  );
  if (hover && !rc.activeHandleId) {
    drawCrosshair(ctx, region, hover, palette, `x=${formatNum(invX(hover.px), 5)}  y=${formatNum(invY(hover.py), 5)} · 拖动 x 点移动切点`);
  }
}

export function drawRoot(
  rc: RenderContext,
  data: {
    response: ZeroBatchResponse;
    steps: ZeroStep[];
    fnName: string;
    a: number;
    b: number;
    autoZoom: boolean;
    plotMin: number;
    plotMax: number;
  },
  curve?: CurveData
): void {
  const { ctx, w, h, palette, frameIndex, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const region = getSafePlotRegion(w, h, rc.zen);
  const idx = Math.min(frameIndex, data.steps.length - 1);
  const step = data.steps[idx];

  let xmin0 = data.plotMin;
  let xmax0 = data.plotMax;
  if (data.autoZoom && Number.isFinite(step.right - step.left) && step.right > step.left) {
    const pad = Math.max((step.right - step.left) * 0.45, 1e-10);
    xmin0 = step.left - pad;
    xmax0 = step.right + pad;
  }

  let ymin = Math.min(0, step.fmid);
  let ymax = Math.max(0, step.fmid);
  if (curve && curve.count > 0) {
    for (let i = 0; i < curve.count; i++) {
      const cx = curve.points[i * 2];
      const y = curve.points[i * 2 + 1];
      if (!Number.isFinite(y) || cx < xmin0 || cx > xmax0) continue;
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
    }
  }
  if (ymax - ymin < 1e-6) {
    ymax += 1;
    ymin -= 1;
  }
  const padY = (ymax - ymin) * 0.16;
  const world = applyWorldZoom(xmin0, xmax0, ymin - padY, ymax + padY, view, region);
  const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', data.fnName);

  const y0 = mapY(0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.left, region.top, region.width, region.height);
  ctx.clip();

  // Volumetric cyan light curtain for active bracket
  const bx1 = mapX(step.left);
  const bx2 = mapX(step.right);
  const cGrad = ctx.createLinearGradient(0, region.top, 0, region.bottom);
  cGrad.addColorStop(0, withAlpha(palette.curve, palette.isPaper ? 0.16 : 0.24));
  cGrad.addColorStop(0.5, withAlpha(palette.curve, palette.isPaper ? 0.08 : 0.10));
  cGrad.addColorStop(1, withAlpha(palette.curve, palette.isPaper ? 0.16 : 0.22));
  ctx.fillStyle = cGrad;
  ctx.fillRect(bx1, region.top, Math.max(2, bx2 - bx1), region.height);
  ctx.strokeStyle = withAlpha(palette.curve, 0.85);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bx1, region.top);
  ctx.lineTo(bx1, region.bottom);
  ctx.moveTo(bx2, region.top);
  ctx.lineTo(bx2, region.bottom);
  ctx.stroke();

  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.4, !palette.isPaper);

  // Midpoint probe laser
  const mx = mapX(step.mid);
  const my = mapY(clamp(step.fmid, world.ymin, world.ymax));
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx, y0);
  ctx.stroke();
  ctx.setLineDash([]);
  drawGlowingPoint(ctx, mx, my, palette.primary, 5.2, palette);

  // Double target-lock pulse reticle on convergence
  if (idx >= data.steps.length - 1) {
    const rx = mapX(data.response.root);
    ctx.strokeStyle = withAlpha(palette.ok, 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rx, y0, 12, 0, TAU);
    ctx.stroke();
    drawGlowingPoint(ctx, rx, y0, palette.ok, 5, palette, clockSec);
  }
  ctx.restore();

  drawStageBadgeText(
    ctx,
    `步 ${idx + 1}/${data.steps.length}  [${formatNum(step.left, 7)}, ${formatNum(step.right, 7)}]  f(mid)=${formatNum(step.fmid, 3)}`,
    region.left,
    region.top - 22,
    idx >= data.steps.length - 1 ? palette.ok : palette.curve
  );
  if (hover) {
    drawCrosshair(ctx, region, hover, palette, `x=${formatNum(invX(hover.px), 6)}  y=${formatNum(invY(hover.py), 6)}`);
  }
}

export function drawExtremum(
  rc: RenderContext,
  data: {
    response: ExtremumBatchResponse;
    steps: { left: number; right: number; x1: number; x2: number; f1: number; f2: number; bestX: number; bestF: number }[];
    fnName: string;
    a: number;
    b: number;
    plotMin: number;
    plotMax: number;
  },
  curve?: CurveData
): void {
  const { ctx, w, h, palette, frameIndex, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const region = getSafePlotRegion(w, h, rc.zen);
  const idx = Math.min(frameIndex, data.steps.length - 1);
  const step = data.steps[idx];

  let ymin = step.bestF;
  let ymax = step.bestF;
  if (curve && curve.count > 0) {
    for (let i = 0; i < curve.count; i++) {
      const y = curve.points[i * 2 + 1];
      if (!Number.isFinite(y)) continue;
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
    }
  }
  if (ymax - ymin < 1e-6) {
    ymax += 1;
    ymin -= 1;
  }
  const padY = (ymax - ymin) * 0.14;
  const world = applyWorldZoom(data.plotMin, data.plotMax, ymin - padY, ymax + padY, view, region);
  const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', data.fnName);

  ctx.save();
  ctx.beginPath();
  ctx.rect(region.left, region.top, region.width, region.height);
  ctx.clip();

  // Dim discarded region outside [left, right] + illuminate golden corridor
  const bx1 = mapX(step.left);
  const bx2 = mapX(step.right);
  ctx.fillStyle = withAlpha(palette.ink, palette.isPaper ? 0.08 : 0.24);
  ctx.fillRect(region.left, region.top, Math.max(0, bx1 - region.left), region.height);
  ctx.fillRect(bx2, region.top, Math.max(0, region.right - bx2), region.height);

  const corGrad = ctx.createLinearGradient(0, region.top, 0, region.bottom);
  corGrad.addColorStop(0, withAlpha(palette.primary, 0.18));
  corGrad.addColorStop(1, withAlpha(palette.primary, 0.03));
  ctx.fillStyle = corGrad;
  ctx.fillRect(bx1, region.top, Math.max(1, bx2 - bx1), region.height);

  ctx.strokeStyle = withAlpha(palette.primary, 0.72);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(bx1, region.top);
  ctx.lineTo(bx1, region.bottom);
  ctx.moveTo(bx2, region.top);
  ctx.lineTo(bx2, region.bottom);
  ctx.stroke();

  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.4, !palette.isPaper);

  [
    { x: step.x1, y: step.f1 },
    { x: step.x2, y: step.f2 }
  ].forEach((p) => {
    if (!Number.isFinite(p.y)) return;
    const px = mapX(p.x);
    const py = mapY(p.y);
    ctx.strokeStyle = withAlpha(palette.curve, 0.45);
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, region.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    drawGlowingPoint(ctx, px, py, palette.curve, 4.4, palette);
  });

  const ox = mapX(step.bestX);
  const oy = mapY(step.bestF);
  ctx.strokeStyle = withAlpha(palette.ok, 0.65);
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(region.left, oy);
  ctx.lineTo(region.right, oy);
  ctx.stroke();
  ctx.setLineDash([]);
  drawGlowingPoint(ctx, ox, oy, palette.primary, 5.8, palette, clockSec);
  ctx.restore();

  drawStageBadgeText(
    ctx,
    `黄金分割 ${idx + 1}/${data.steps.length}  最优 x*=${formatNum(step.bestX, 7)}  f*=${formatNum(step.bestF, 7)}`,
    region.left,
    region.top - 22,
    palette.primary
  );
  if (hover) {
    drawCrosshair(ctx, region, hover, palette, `x=${formatNum(invX(hover.px), 5)}  y=${formatNum(invY(hover.py), 5)}`);
  }
}
