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
  drawGridAndAxes,
  drawStageBadgeText,
  getSafePlotRegion,
  type RenderContext
} from './primitives';

const TAU = Math.PI * 2;

export function drawIntegral(
  rc: RenderContext,
  data: { response: IntegralBatchResponse; fnName: string; race: boolean },
  curve?: CurveData
): void {
  const { ctx, w, h, palette, frameIndex, view, hover } = rc;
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
  const padX = (res.b - res.a) * 0.06;
  const world = applyWorldZoom(res.a - padX, res.b + padX, ymin - padY, ymax + padY, view, region);
  const { mapX, mapY, invX } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', data.fnName);

  const yZero = mapY(0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.left, region.top, region.width, region.height);
  ctx.clip();

  // Midpoint rectangles from C++ slices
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

    ctx.fillStyle = withAlpha(
      s.y >= 0 ? palette.primary : palette.race,
      isHovered ? 0.36 : palette.isPaper ? 0.16 : 0.2
    );
    ctx.fillRect(x0 + 0.5, top, Math.max(0.8, x1 - x0 - 1), rectH);
    ctx.strokeStyle = withAlpha(s.y >= 0 ? palette.primary : palette.race, isHovered ? 0.95 : 0.55);
    ctx.lineWidth = isHovered ? 1.5 : 0.9;
    ctx.strokeRect(x0 + 0.5, top, Math.max(0.8, x1 - x0 - 1), rectH);
  }

  // Trapezoid overlay chords in race mode
  if (data.race && slices.length <= 64 && curve && curve.count >= 2) {
    ctx.strokeStyle = palette.curve;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    const k = Math.max(2, Math.min(raceItem.n, 32));
    for (let i = 0; i <= k; i++) {
      const targetX = res.a + ((res.b - res.a) * i) / k;
      const sampleIdx = clamp(Math.round((i / k) * (curve.count - 1)), 0, curve.count - 1);
      const y = curve.points[sampleIdx * 2 + 1];
      if (!Number.isFinite(y)) continue;
      const px = mapX(targetX);
      const py = mapY(y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Exact high-density C++ curve from linear memory HEAPF64
  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.3);
  ctx.restore();

  drawStageBadgeText(
    ctx,
    `n=${raceItem.n}  中点 ${formatNum(raceItem.midVal, 8)}  梯形 ${formatNum(raceItem.trapVal, 8)}  Simpson ${formatNum(raceItem.simpVal, 9)}`,
    region.left,
    region.top - 22,
    palette.primary
  );

  if (hover) {
    const label = hoveredSlice
      ? `x_mid=${formatNum(hoveredSlice.x, 5)}  f=${formatNum(hoveredSlice.y, 5)}  area=${formatNum(hoveredSlice.y * hoveredSlice.w, 5)}`
      : `x=${formatNum(invX(hover.px), 5)}`;
    drawCrosshair(ctx, region, hover, palette, label);
  }
}

export function drawDerivative(
  rc: RenderContext,
  data: { response: DerivativeBatchResponse; fnName: string; halfSpan: number },
  curve?: CurveData
): void {
  const { ctx, w, h, palette, frameIndex, view, hover } = rc;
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

  // Exact tangent line (if analytic exact derivative is known from C++)
  if (res.hasExact && res.exact !== null) {
    const lx = world.xmin;
    const rx = world.xmax;
    const ly = res.centerValue + res.exact * (lx - res.x);
    const ry = res.centerValue + res.exact * (rx - res.x);
    ctx.strokeStyle = withAlpha(palette.ok, 0.72);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(mapX(lx), mapY(ly));
    ctx.lineTo(mapX(rx), mapY(ry));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Δx / Δy right triangle between (x-h, f(x-h)) and (x+h, f(x+h))
  const pxL = mapX(f.leftPoint);
  const pyL = mapY(f.leftValue);
  const pxR = mapX(f.rightPoint);
  const pyR = mapY(f.rightValue);
  ctx.fillStyle = withAlpha(palette.curve, 0.12);
  ctx.beginPath();
  ctx.moveTo(pxL, pyL);
  ctx.lineTo(pxR, pyL);
  ctx.lineTo(pxR, pyR);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(palette.curve, 0.55);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Extended secant line from C++ central difference endpoints
  const extL = world.xmin;
  const extR = world.xmax;
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mapX(extL), mapY(res.centerValue + f.value * (extL - res.x)));
  ctx.lineTo(mapX(extR), mapY(res.centerValue + f.value * (extR - res.x)));
  ctx.stroke();

  // Original C++ function curve
  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.3);

  // Secant sample points
  [
    { x: f.leftPoint, y: f.leftValue, c: palette.curve },
    { x: f.rightPoint, y: f.rightValue, c: palette.curve },
    { x: res.x, y: res.centerValue, c: palette.primary }
  ].forEach((pt, idx) => {
    ctx.fillStyle = pt.c;
    ctx.strokeStyle = palette.surface;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mapX(pt.x), mapY(pt.y), idx === 2 ? 5.2 : 4.2, 0, TAU);
    ctx.fill();
    ctx.stroke();
  });

  ctx.restore();

  drawStageBadgeText(
    ctx,
    `割线收束 h=${formatNum(f.h, 4)}  差商=${formatNum(f.value, 9)}${res.hasExact ? `  真值=${formatNum(res.exact, 9)}` : ''}`,
    region.left,
    region.top - 22,
    palette.primary
  );
  if (hover) {
    drawCrosshair(ctx, region, hover, palette, `x=${formatNum(invX(hover.px), 5)}  y=${formatNum(invY(hover.py), 5)}`);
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
  const { ctx, w, h, palette, frameIndex, view, hover } = rc;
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

  // Active bisection bracket band
  const bx1 = mapX(step.left);
  const bx2 = mapX(step.right);
  ctx.fillStyle = withAlpha(palette.curve, palette.isPaper ? 0.1 : 0.14);
  ctx.fillRect(bx1, region.top, Math.max(2, bx2 - bx1), region.height);
  ctx.strokeStyle = withAlpha(palette.curve, 0.72);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(bx1, region.top);
  ctx.lineTo(bx1, region.bottom);
  ctx.moveTo(bx2, region.top);
  ctx.lineTo(bx2, region.bottom);
  ctx.stroke();

  // Function curve
  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.3);

  // Midpoint vertical probe and residual marker
  const mx = mapX(step.mid);
  const my = mapY(clamp(step.fmid, world.ymin, world.ymax));
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx, y0);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = palette.primary;
  ctx.strokeStyle = palette.surface;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx, my, 5, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // Locked root marker on final step
  if (idx >= data.steps.length - 1) {
    const rx = mapX(data.response.root);
    ctx.strokeStyle = palette.ok;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, y0, 9, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = palette.ok;
    ctx.beginPath();
    ctx.arc(rx, y0, 4, 0, TAU);
    ctx.fill();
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
  const { ctx, w, h, palette, frameIndex, view, hover } = rc;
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

  // Dim discarded region outside [left, right]
  const bx1 = mapX(step.left);
  const bx2 = mapX(step.right);
  ctx.fillStyle = withAlpha(palette.ink, palette.isPaper ? 0.06 : 0.18);
  ctx.fillRect(region.left, region.top, Math.max(0, bx1 - region.left), region.height);
  ctx.fillRect(bx2, region.top, Math.max(0, region.right - bx2), region.height);

  // Active golden section bracket lines
  ctx.strokeStyle = withAlpha(palette.primary, 0.55);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bx1, region.top);
  ctx.lineTo(bx1, region.bottom);
  ctx.moveTo(bx2, region.top);
  ctx.lineTo(bx2, region.bottom);
  ctx.stroke();

  // Function curve
  drawCurveF64(ctx, curve, mapX, mapY, palette.ink, 2.3);

  // Golden probe points x1, x2
  [
    { x: step.x1, y: step.f1, lbl: 'x₁' },
    { x: step.x2, y: step.f2, lbl: 'x₂' }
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
    ctx.fillStyle = palette.curve;
    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, TAU);
    ctx.fill();
  });

  // Best point horizontal guide + target marker
  const ox = mapX(step.bestX);
  const oy = mapY(step.bestF);
  ctx.strokeStyle = withAlpha(palette.ok, 0.6);
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(region.left, oy);
  ctx.lineTo(region.right, oy);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = palette.primary;
  ctx.strokeStyle = palette.surface;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox, oy, 5.5, 0, TAU);
  ctx.fill();
  ctx.stroke();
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
