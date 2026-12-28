import type {
  BigBatchResponse,
  BigIntStep,
  CurveData,
  LinearBatchResponse,
  LinearElimStep,
  MatrixBatchResponse,
  MatrixStep,
  QuadraticBatchResponse,
  RadixBatchResponse
} from '../../types/math';
import { clamp, formatNum, groupBigDigits, withAlpha } from '../../utils/format';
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

export function drawLinear2D(
  rc: RenderContext,
  data: { response: LinearBatchResponse; steps: LinearElimStep[]; inputA: number[]; inputB: number[]; viewMode: '3d' | 'elim' }
): void {
  const { ctx, w, h, palette, frameIndex, view, hover } = rc;
  drawBackground(ctx, w, h, palette);
  const res = data.response;
  const step = data.steps[Math.min(frameIndex, data.steps.length - 1)];

  if (res.n === 2 && data.viewMode !== 'elim') {
    const region = getSafePlotRegion(w, h, rc.zen);
    const sx = res.x[0];
    const sy = res.x[1];
    const span = Math.max(4, Math.abs(sx) * 1.8 + 2, Math.abs(sy) * 1.8 + 2);
    const world = applyWorldZoom(-span, span, -span, span, view, region);
    const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x₁', 'x₂');

    ctx.save();
    ctx.beginPath();
    ctx.rect(region.left, region.top, region.width, region.height);
    ctx.clip();

    const colors = [palette.primary, palette.curve];
    for (let i = 0; i < 2; i++) {
      const a = data.inputA[i * 2];
      const b = data.inputA[i * 2 + 1];
      const d = data.inputB[i];
      ctx.strokeStyle = colors[i];
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      if (Math.abs(b) < 1e-15) {
        if (Math.abs(a) > 1e-15) {
          const px = mapX(d / a);
          ctx.moveTo(px, region.top);
          ctx.lineTo(px, region.bottom);
        }
      } else {
        const y1 = (d - a * world.xmin) / b;
        const y2 = (d - a * world.xmax) / b;
        ctx.moveTo(mapX(world.xmin), mapY(y1));
        ctx.lineTo(mapX(world.xmax), mapY(y2));
      }
      ctx.stroke();
    }

    const px = mapX(sx);
    const py = mapY(sy);
    ctx.strokeStyle = palette.ok;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = palette.ok;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    drawStageBadgeText(ctx, `交点解 x* = (${formatNum(sx, 7)}, ${formatNum(sy, 7)})  相对残差 ${formatNum(res.relativeResidual, 2)}`, region.left, region.top - 22, palette.ok);
    if (hover) drawCrosshair(ctx, region, hover, palette, `x₁=${formatNum(invX(hover.px), 4)}  x₂=${formatNum(invY(hover.py), 4)}`);
    return;
  }

  // Augmented matrix heatmap & elimination stepper (for 2x2..6x6)
  const n = res.n;
  const cols = n + 1;
  const area = getSafePlotRegion(w, h, rc.zen);
  const cellW = Math.min(118, Math.floor((area.width - 80) / cols));
  const cellH = Math.min(64, Math.floor((area.height - 90) / n));
  const gridW = cellW * cols + 14; // gap before RHS b column
  const gridH = cellH * n;
  const gx = (w - gridW) * 0.5;
  const gy = (area.top + area.bottom - gridH) * 0.5;

  const phaseNames: Record<string, string> = {
    init: '初始增广矩阵 [A | b]',
    swap: `主元行交换 R${step.pivotRow + 1} ↔ R${step.targetRow + 1}`,
    eliminate: `行消元 R${step.targetRow + 1} ← R${step.targetRow + 1} − (${formatNum(step.factor, 4)})·R${step.pivotRow + 1}`,
    backsub: `回代求解 x${step.pivotCol + 1}`,
    done: '高斯消元完成 · 全解锁定'
  };

  drawStageBadgeText(ctx, `步 ${frameIndex + 1}/${data.steps.length}  ·  ${phaseNames[step.phase] ?? step.phase}`, area.left, area.top - 22, palette.primary);

  if (step.augMatrix.length === n * cols) {
    let maxMag = 1;
    for (const v of step.augMatrix) {
      if (v !== null && Number.isFinite(v)) maxMag = Math.max(maxMag, Math.abs(v));
    }

    ctx.save();
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < cols; j++) {
        const isRhs = j === n;
        const val = step.augMatrix[i * cols + j];
        const x = gx + j * cellW + (isRhs ? 14 : 0);
        const y = gy + i * cellH;
        const isPivot = step.pivotRow === i && step.pivotCol === j;
        const isTargetRow = step.phase === 'eliminate' && step.targetRow === i;

        const intensity = val !== null && Number.isFinite(val) ? clamp(Math.abs(val) / maxMag, 0, 1) : 0;
        ctx.fillStyle = isPivot
          ? withAlpha(palette.primary, 0.28)
          : isTargetRow
            ? withAlpha(palette.curve, 0.16)
            : withAlpha(palette.ink, 0.025 + intensity * 0.06);
        ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
        ctx.strokeStyle = isPivot ? palette.primary : isTargetRow ? withAlpha(palette.curve, 0.65) : palette.gridMajor;
        ctx.lineWidth = isPivot ? 1.8 : 1;
        ctx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4);

        ctx.fillStyle = val === 0 ? palette.inkMuted : palette.ink;
        ctx.font = `500 ${n >= 5 ? 11 : 13}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatNum(val, n >= 5 ? 4 : 6), x + cellW * 0.5, y + cellH * 0.5);
      }
    }

    // Augmented bar separator
    ctx.strokeStyle = palette.axisLine;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx + n * cellW + 7, gy - 6);
    ctx.lineTo(gx + n * cellW + 7, gy + gridH + 6);
    ctx.stroke();

    // Column labels
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.inkMuted;
    ctx.textAlign = 'center';
    for (let j = 0; j < n; j++) ctx.fillText(`x${j + 1}`, gx + j * cellW + cellW * 0.5, gy - 16);
    ctx.fillText('b', gx + n * cellW + 14 + cellW * 0.5, gy - 16);

    // Partial/Final solution strip
    if (step.partialX && step.partialX.length === n) {
      const sy = gy + gridH + 22;
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.ok;
      ctx.textAlign = 'center';
      const txt = step.partialX.map((v, idx) => `x${idx + 1}=${v === null ? '?' : formatNum(v, 5)}`).join('   ');
      ctx.fillText(txt, gx + gridW * 0.5, sy);
    }
    ctx.restore();
  }
}

export function drawQuadratic(
  rc: RenderContext,
  data: { response: QuadraticBatchResponse; viewMode: 'both' | 'parabola' | 'complex'; xmin: number; xmax: number; canPlotParabola: boolean },
  curve?: CurveData
): void {
  const { ctx, w, h, palette, view, hover } = rc;
  drawBackground(ctx, w, h, palette);
  const res = data.response;
  const region = getSafePlotRegion(w, h, rc.zen);
  const dual = data.viewMode === 'both' && data.canPlotParabola && w >= 720;

  // Left: Parabola y = ax² + bx + c
  if ((data.viewMode === 'parabola' || dual) && data.canPlotParabola) {
    const pRegion = dual
      ? { ...region, right: Math.round(w * 0.5 - 18), width: Math.round(w * 0.5 - 18) - region.left }
      : region;
    let ymin = 0;
    let ymax = 0;
    if (curve && curve.count > 0) {
      for (let i = 0; i < curve.count; i++) {
        const y = curve.points[i * 2 + 1];
        if (!Number.isFinite(y)) continue;
        ymin = Math.min(ymin, y);
        ymax = Math.max(ymax, y);
      }
    }
    if (ymax - ymin < 1e-6) {
      ymax += 2;
      ymin -= 2;
    }
    const padY = (ymax - ymin) * 0.14;
    const world = applyWorldZoom(data.xmin, data.xmax, ymin - padY, ymax + padY, view, pRegion);
    const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, pRegion, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', 'y');

    ctx.save();
    ctx.beginPath();
    ctx.rect(pRegion.left, pRegion.top, pRegion.width, pRegion.height);
    ctx.clip();

    drawCurveF64(ctx, curve, mapX, mapY, palette.curve, 2.3);

    // Axis of symmetry & vertex
    if (res.vertexFinite && res.vertexX !== null && res.vertexY !== null) {
      const vx = mapX(res.vertexX);
      const vy = mapY(res.vertexY);
      ctx.strokeStyle = withAlpha(palette.inkMuted, 0.5);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(vx, pRegion.top);
      ctx.lineTo(vx, pRegion.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = palette.primary;
      ctx.beginPath();
      ctx.arc(vx, vy, 4.5, 0, TAU);
      ctx.fill();
    }

    // Real roots on y = 0
    if (res.kind !== 0) {
      const y0 = mapY(0);
      [res.re1, res.re2].forEach((rx) => {
        ctx.fillStyle = palette.ok;
        ctx.strokeStyle = palette.surface;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mapX(rx), y0, 5.2, 0, TAU);
        ctx.fill();
        ctx.stroke();
      });
    }
    ctx.restore();
    drawStageBadgeText(ctx, '实函数抛物线 y = ax² + bx + c', pRegion.left, pRegion.top - 22, palette.curve);
    if (hover && hover.px <= pRegion.right) {
      drawCrosshair(ctx, pRegion, hover, palette, `x=${formatNum(invX(hover.px), 4)}  y=${formatNum(invY(hover.py), 4)}`);
    }
  }

  // Right: Complex Plane ℂ
  if (data.viewMode === 'complex' || dual || !data.canPlotParabola) {
    const cRegion = dual
      ? { ...region, left: Math.round(w * 0.5 + 18), width: region.right - Math.round(w * 0.5 + 18) }
      : region;
    const ext = Math.max(2, Math.abs(res.re1) * 1.4, Math.abs(res.re2) * 1.4, Math.abs(res.im1) * 1.4);
    const { mapX, mapY } = drawGridAndAxes(ctx, cRegion, -ext, ext, -ext, ext, palette, 'Re', 'Im');
    const ox = mapX(0);
    const oy = mapY(0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(cRegion.left, cRegion.top, cRegion.width, cRegion.height);
    ctx.clip();

    // Conjugate link
    if (res.kind === 0) {
      ctx.strokeStyle = withAlpha(palette.race, 0.5);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mapX(res.re1), mapY(res.im1));
      ctx.lineTo(mapX(res.re2), mapY(res.im2));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const roots = [
      { re: res.re1, im: res.im1, c: palette.primary, lbl: 'x₁' },
      { re: res.re2, im: res.im2, c: palette.ok, lbl: 'x₂' }
    ];
    roots.forEach((rt, i) => {
      if (i === 1 && res.kind === 1) return;
      const px = mapX(rt.re);
      const py = mapY(rt.im);
      ctx.strokeStyle = withAlpha(rt.c, 0.65);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = rt.c;
      ctx.strokeStyle = palette.surface;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
    drawStageBadgeText(ctx, '复平面 ℂ 根向量分布', cRegion.left, cRegion.top - 22, palette.primary);
  }
}

export function drawMatrix2D(
  rc: RenderContext,
  data: { response: MatrixBatchResponse; steps: MatrixStep[]; n: number; op: string; viewMode: 'geom' | 'trace'; inputA: string[]; inputB: string[] }
): void {
  const { ctx, w, h, palette, frameIndex, view, animPhase } = rc;
  drawBackground(ctx, w, h, palette);
  const res = data.response;
  const step = data.steps[Math.min(frameIndex, data.steps.length - 1)];

  // 2x2 Geometry Linear Transformation View (morphs I -> M smoothly!)
  if (res.rows === 2 && res.cols === 2 && data.viewMode === 'geom') {
    const region = getSafePlotRegion(w, h, rc.zen);
    const vals = res.values.map(Number);
    const finite = vals.every(Number.isFinite);
    if (finite) {
      const [ta, tb, tc, td] = vals;
      // Smooth interpolation factor for geometric intuition (driven strictly from I -> C++ matrix M)
      const t = clamp(animPhase, 0, 1);
      const a = 1 + (ta - 1) * t;
      const b = tb * t;
      const c = tc * t;
      const d = 1 + (td - 1) * t;
      const maxAbs = Math.max(3, Math.abs(ta) + Math.abs(tb), Math.abs(tc) + Math.abs(td));
      const world = applyWorldZoom(-maxAbs, maxAbs, -maxAbs, maxAbs, view, region);
      const { mapX, mapY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', 'y');
      const tx = (x: number, y: number) => mapX(a * x + b * y);
      const ty = (x: number, y: number) => mapY(c * x + d * y);

      ctx.save();
      ctx.beginPath();
      ctx.rect(region.left, region.top, region.width, region.height);
      ctx.clip();

      // Transformed lattice
      const range = Math.ceil(maxAbs);
      ctx.strokeStyle = withAlpha(palette.curve, palette.isPaper ? 0.25 : 0.22);
      ctx.lineWidth = 1;
      for (let k = -range; k <= range; k++) {
        ctx.beginPath();
        ctx.moveTo(tx(k, -range), ty(k, -range));
        ctx.lineTo(tx(k, range), ty(k, range));
        ctx.moveTo(tx(-range, k), ty(-range, k));
        ctx.lineTo(tx(range, k), ty(range, k));
        ctx.stroke();
      }

      // Transformed unit square area (visualizes determinant |det|)
      ctx.fillStyle = withAlpha(palette.primary, 0.16);
      ctx.strokeStyle = withAlpha(palette.primary, 0.72);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tx(0, 0), ty(0, 0));
      ctx.lineTo(tx(1, 0), ty(1, 0));
      ctx.lineTo(tx(1, 1), ty(1, 1));
      ctx.lineTo(tx(0, 1), ty(0, 1));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Basis vectors e1, e2
      const ox = tx(0, 0);
      const oy = ty(0, 0);
      const drawVec = (vx: number, vy: number, color: string, lbl: string) => {
        const px = tx(vx, vy);
        const py = ty(vx, vy);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, TAU);
        ctx.fill();
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(lbl, px + 8, py - 8);
      };
      drawVec(1, 0, palette.primary, 'e₁');
      drawVec(0, 1, palette.race, 'e₂');
      ctx.restore();

      drawStageBadgeText(
        ctx,
        `线性变换 I → M (t=${t.toFixed(2)})  det = ${res.hasDeterminant ? formatNum(res.determinant, 5) : '—'}  tr = ${res.trace ?? '—'}`,
        region.left,
        region.top - 22,
        palette.primary
      );
      return;
    }
  }

  // Exact Decimal Matrix Step Grid (for any 2..6 order or trace mode)
  const area = getSafePlotRegion(w, h, rc.zen);
  const rows = res.rows;
  const cols = res.cols;
  const cellW = Math.min(130, Math.floor((area.width - 40) / cols));
  const cellH = Math.min(62, Math.floor((area.height - 130) / rows));
  const gridW = cellW * cols;
  const gridH = cellH * rows;
  const gx = (w - gridW) * 0.5;
  const gy = area.top + 38;
  const snap = step.snapshot && step.snapshot.length === rows * cols ? step.snapshot : res.values;

  drawStageBadgeText(ctx, `步 ${frameIndex + 1}/${data.steps.length} · ${step.phase} ${step.detail}`, area.left, area.top - 22, palette.primary);

  ctx.save();
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const val = snap[i * cols + j] ?? '0';
      const x = gx + j * cellW;
      const y = gy + i * cellH;
      const active = step.row === i && step.col === j;
      ctx.fillStyle = active ? withAlpha(palette.primary, 0.24) : palette.surface;
      ctx.strokeStyle = active ? palette.primary : palette.gridMajor;
      ctx.lineWidth = active ? 2 : 1;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
      ctx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4);

      ctx.fillStyle = palette.ink;
      ctx.font = `500 ${val.length > 10 ? 10 : 12.5}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const shown = val.length > 15 ? val.slice(0, 14) + '…' : val;
      ctx.fillText(shown, x + cellW * 0.5, y + cellH * 0.5);
    }
  }

  // Exact big_int dot-product terms detail line
  if (step.terms && step.terms.length > 0) {
    const ty = gy + gridH + 28;
    ctx.font = '500 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.ink2;
    ctx.textAlign = 'center';
    const expr = step.terms.join('  +  ');
    const maxLen = Math.floor(area.width / 7.5);
    ctx.fillText(expr.length > maxLen ? expr.slice(0, maxLen) + '…' : expr, w * 0.5, ty);
  }
  ctx.restore();
}

export function drawBase(rc: RenderContext, res: RadixBatchResponse): void {
  const { ctx, w, h, palette, frameIndex } = rc;
  drawBackground(ctx, w, h, palette);
  const area = getSafePlotRegion(w, h, rc.zen);
  const decLen = res.decodeSteps.length;
  const inDecode = frameIndex < decLen;
  const midX = w * 0.5;
  const topY = area.top + 28;

  drawStageBadgeText(
    ctx,
    `两阶段转换 · (${res.input})_${res.inBase} → ${res.decimalValue}_10 → (${res.value})_${res.outBase}`,
    area.left,
    area.top - 22,
    palette.primary
  );

  // Phase 1 column: Weighted positional expansion
  const colW = Math.min(340, area.width * 0.43);
  const lx = midX - colW - 24;
  const rx = midX + 24;
  const rowH = Math.min(34, Math.max(22, (area.height - 90) / Math.max(1, Math.max(res.decodeSteps.length, res.encodeSteps.length))));

  ctx.save();
  ctx.font = '600 12px "Manrope", sans-serif';
  ctx.fillStyle = inDecode ? palette.primary : palette.ink2;
  ctx.textAlign = 'left';
  ctx.fillText(`① 按权展开 (base ${res.inBase} → 10)`, lx, topY);

  const visibleDec = Math.min(res.decodeSteps.length, 12);
  for (let i = 0; i < visibleDec; i++) {
    const d = res.decodeSteps[i];
    const y = topY + 26 + i * rowH;
    const active = i === frameIndex;
    const done = i <= frameIndex;
    ctx.fillStyle = active ? withAlpha(palette.primary, 0.2) : done ? withAlpha(palette.curve, 0.08) : palette.surface;
    ctx.strokeStyle = active ? palette.primary : palette.gridMajor;
    ctx.fillRect(lx, y, colW, rowH - 4);
    ctx.strokeRect(lx, y, colW, rowH - 4);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = done ? palette.ink : palette.inkMuted;
    ctx.textBaseline = 'middle';
    ctx.fillText(`'${d.digit}' (${d.digitValue}) · ${res.inBase}^${d.power}  →  ${d.runningDec}`, lx + 10, y + (rowH - 4) * 0.5);
  }

  // Phase 2 column: Division-by-radix remainder stack
  ctx.font = '600 12px "Manrope", sans-serif';
  ctx.fillStyle = !inDecode ? palette.curve : palette.ink2;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`② 短除取余 (10 → base ${res.outBase})`, rx, topY);

  const encIdx = frameIndex - decLen;
  const visibleEnc = Math.min(res.encodeSteps.length, 12);
  for (let i = 0; i < visibleEnc; i++) {
    const e = res.encodeSteps[i];
    const y = topY + 26 + i * rowH;
    const active = i === encIdx;
    const done = i <= encIdx;
    ctx.fillStyle = active ? withAlpha(palette.curve, 0.22) : done ? withAlpha(palette.ok, 0.1) : palette.surface;
    ctx.strokeStyle = active ? palette.curve : palette.gridMajor;
    ctx.fillRect(rx, y, colW, rowH - 4);
    ctx.strokeRect(rx, y, colW, rowH - 4);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = done ? palette.ink : palette.inkMuted;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${e.dividend} ÷ ${e.base} = ${e.quotient} … 余 ${e.remainder} ('${e.digit}')`, rx + 10, y + (rowH - 4) * 0.5);
  }

  // Connecting center bridge indicator
  ctx.strokeStyle = palette.axisLine;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(midX - 18, topY + 56);
  ctx.lineTo(midX + 18, topY + 56);
  ctx.stroke();

  // Bottom output tape
  const by = area.bottom - 38;
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.ok;
  ctx.textAlign = 'center';
  ctx.fillText(`逆序拼装结果：${res.value}`, midX, by);
  ctx.restore();
}

export function drawHighPrecision(
  rc: RenderContext,
  data: { response: BigBatchResponse; steps: BigIntStep[]; expression: string }
): void {
  const { ctx, w, h, palette, frameIndex } = rc;
  drawBackground(ctx, w, h, palette);
  const area = getSafePlotRegion(w, h, rc.zen);
  const res = data.response;
  const activeStep = data.steps[Math.min(frameIndex, data.steps.length - 1)];

  drawStageBadgeText(
    ctx,
    `Shunting-Yard 显式运算符栈 · 规约 ${activeStep.step}/${res.totalSteps}  (${res.digits} 位无损十进制整数)`,
    area.left,
    area.top - 22,
    palette.primary
  );

  ctx.save();
  // Active reduction card in center
  const cardW = Math.min(680, area.width - 24);
  const cardH = 128;
  const cx = (w - cardW) * 0.5;
  const cy = area.top + 16;

  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = palette.gridMajor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cardW, cardH, 10);
  ctx.fill();
  ctx.stroke();

  const fmtLong = (s: string) => (s.length > 48 ? s.slice(0, 26) + ' … ' + s.slice(-18) : s);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '600 11px "Manrope", sans-serif';
  ctx.fillStyle = palette.primary;
  ctx.fillText(`当前归约运算符：${activeStep.op}   |   值栈深度 ${activeStep.valueStackSize}   |   符号栈深度 ${activeStep.opStackSize}`, cx + 18, cy + 14);

  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.ink2;
  ctx.fillText(`L: ${activeStep.left ? fmtLong(activeStep.left) : '(一元运算)'}`, cx + 18, cy + 38);
  ctx.fillText(`R: ${fmtLong(activeStep.right)}`, cx + 18, cy + 60);

  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.moveTo(cx + 18, cy + 84);
  ctx.lineTo(cx + cardW - 18, cy + 84);
  ctx.stroke();

  ctx.fillStyle = palette.ok;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(`= ${fmtLong(activeStep.result)}`, cx + 18, cy + 96);

  // Recent reduction history timeline bars
  const histTop = cy + cardH + 18;
  const histH = Math.max(70, area.bottom - histTop - 62);
  const visible = Math.min(data.steps.length, Math.max(1, Math.floor(histH / 25)));
  const startIdx = Math.max(0, Math.min(frameIndex - Math.floor(visible * 0.5), data.steps.length - visible));

  for (let k = 0; k < visible; k++) {
    const idx = startIdx + k;
    const st = data.steps[idx];
    const y = histTop + k * 24;
    const active = idx === frameIndex;
    ctx.fillStyle = active ? withAlpha(palette.primary, 0.16) : withAlpha(palette.ink, 0.025);
    ctx.fillRect(cx, y, cardW, 20);
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = active ? palette.ink : palette.ink2;
    ctx.textBaseline = 'middle';
    const preview = st.result.length > 38 ? st.result.slice(0, 36) + '…' : st.result;
    ctx.fillText(`#${String(st.step).padStart(2, '0')}  [${st.op.padEnd(6, ' ')}]  →  ${preview}`, cx + 12, y + 10);
  }

  // Final grouped digit tape cleanly inside safe area bottom
  const tapeY = area.bottom - 44;
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '600 10.5px "Manrope", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(`最终精确十进制串（共 ${res.digits} 位，四位分组）`, cx, tapeY);
  const grouped = groupBigDigits(res.value);
  ctx.fillStyle = palette.ink;
  ctx.font = '500 13.5px "JetBrains Mono", monospace';
  ctx.fillText(grouped.length > 64 ? grouped.slice(0, 62) + '…' : grouped, cx, tapeY + 19);
  ctx.restore();
}
