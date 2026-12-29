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
  drawDragHandle,
  drawGlowingPoint,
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
  const { ctx, w, h, palette, frameIndex, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const res = data.response;
  const step = data.steps[Math.min(frameIndex, data.steps.length - 1)];

  if (res.n === 2 && data.viewMode !== 'elim') {
    const region = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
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
      const drawEqLine = () => {
        ctx.beginPath();
        if (Math.abs(b) < 1e-15) {
          if (Math.abs(a) > 1e-15) {
            const px = mapX(d / a);
            ctx.moveTo(px, region.top); ctx.lineTo(px, region.bottom);
          }
        } else {
          ctx.moveTo(mapX(world.xmin), mapY((d - a * world.xmin) / b));
          ctx.lineTo(mapX(world.xmax), mapY((d - a * world.xmax) / b));
        }
      };
      if (!palette.isPaper) {
        ctx.strokeStyle = withAlpha(colors[i], 0.30); ctx.lineWidth = 8; drawEqLine(); ctx.stroke();
      }
      ctx.strokeStyle = colors[i]; ctx.lineWidth = 2.5; drawEqLine(); ctx.stroke();
    }

    drawGlowingPoint(ctx, mapX(sx), mapY(sy), palette.ok, 5.8, palette, clockSec);
    ctx.restore();

    drawStageBadgeText(ctx, `交点解 x* = (${formatNum(sx, 7)}, ${formatNum(sy, 7)})  相对残差 ${formatNum(res.relativeResidual, 2)}`, region.left, region.top - 22, palette.ok);
    if (hover) drawCrosshair(ctx, region, hover, palette, `x₁=${formatNum(invX(hover.px), 4)}  x₂=${formatNum(invY(hover.py), 4)}`);
    return;
  }

  const n = res.n;
  const cols = n + 1;
  const area = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
  const cellW = Math.min(118, Math.floor((area.width - 96) / cols));
  const cellH = Math.min(64, Math.floor((area.height - 96) / n));
  const gridW = cellW * cols + 14;
  const gridH = cellH * n;
  const gx = (area.left + area.right - gridW) * 0.5;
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
        const isTargetRow = (step.phase === 'eliminate' || step.phase === 'swap') && step.targetRow === i;

        const intensity = val !== null && Number.isFinite(val) ? clamp(Math.abs(val) / maxMag, 0, 1) : 0;
        ctx.fillStyle = isPivot
          ? withAlpha(palette.primary, 0.34)
          : isTargetRow
            ? withAlpha(palette.curve, 0.22)
            : withAlpha(palette.curve, 0.03 + intensity * 0.08);
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, cellW - 4, cellH - 4, 7);
        ctx.fill();
        ctx.strokeStyle = isPivot ? palette.primary : isTargetRow ? withAlpha(palette.curve, 0.8) : palette.gridMajor;
        ctx.lineWidth = isPivot ? 2 : 1;
        ctx.stroke();

        ctx.fillStyle = val === 0 ? palette.inkMuted : palette.ink;
        ctx.font = `500 ${n >= 5 ? 11 : 13}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatNum(val, n >= 5 ? 4 : 6), x + cellW * 0.5, y + cellH * 0.5);
      }
    }

    if ((step.phase === 'eliminate' || step.phase === 'swap') && step.pivotRow >= 0 && step.targetRow >= 0 && step.pivotRow !== step.targetRow) {
      const py1 = gy + step.pivotRow * cellH + cellH * 0.5;
      const py2 = gy + step.targetRow * cellH + cellH * 0.5;
      const arcX = gx - 10;
      const arcW = Math.min(48, Math.abs(py2 - py1) * 0.45 + 18);
      ctx.strokeStyle = step.phase === 'swap' ? palette.primary : palette.curve;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(arcX, py1);
      ctx.bezierCurveTo(arcX - arcW, py1, arcX - arcW, py2, arcX, py2);
      ctx.stroke();
      drawGlowingPoint(ctx, arcX, py2, step.phase === 'swap' ? palette.primary : palette.curve, 3.8, palette);
    }

    ctx.strokeStyle = palette.axisLine;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx + n * cellW + 7, gy - 6);
    ctx.lineTo(gx + n * cellW + 7, gy + gridH + 6);
    ctx.stroke();

    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.inkMuted;
    ctx.textAlign = 'center';
    for (let j = 0; j < n; j++) ctx.fillText(`x${j + 1}`, gx + j * cellW + cellW * 0.5, gy - 16);
    ctx.fillText('b', gx + n * cellW + 14 + cellW * 0.5, gy - 16);

    if (step.partialX && step.partialX.length === n) {
      const sy = gy + gridH + 22;
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.ok;
      ctx.textAlign = 'center';
      ctx.fillText(step.partialX.map((v, idx) => `x${idx + 1}=${v === null ? '?' : formatNum(v, 5)}`).join('   '), gx + gridW * 0.5, sy);
    }
    ctx.restore();
  }
}

export function drawQuadratic(
  rc: RenderContext,
  data: { response: QuadraticBatchResponse; viewMode: 'both' | 'parabola' | 'complex'; xmin: number; xmax: number; canPlotParabola: boolean },
  curve?: CurveData,
  onDrag?: (patch: { b?: string; c?: string }) => void
): void {
  const { ctx, w, h, palette, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const res = data.response;
  const region = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
  const dual = data.viewMode === 'both' && data.canPlotParabola && (w - (rc.insetLeft ?? 0) - (rc.insetRight ?? 0)) >= 680;
  const midSplitX = Math.round(((rc.insetLeft ?? 0) + (w - (rc.insetRight ?? 0))) * 0.5);

  if ((data.viewMode === 'parabola' || dual) && data.canPlotParabola) {
    const pRegion = dual
      ? { ...region, right: midSplitX - 18, width: midSplitX - 18 - region.left }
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
    if (ymax - ymin < 1e-6) { ymax += 2; ymin -= 2; }
    const padY = (ymax - ymin) * 0.14;
    const world = applyWorldZoom(data.xmin, data.xmax, ymin - padY, ymax + padY, view, pRegion);
    const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, pRegion, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', 'y');

    ctx.save();
    ctx.beginPath();
    ctx.rect(pRegion.left, pRegion.top, pRegion.width, pRegion.height);
    ctx.clip();

    drawCurveF64(ctx, curve, mapX, mapY, palette.curve, 2.5, !palette.isPaper);

    if (res.vertexFinite && res.vertexX !== null && res.vertexY !== null) {
      const vx = mapX(res.vertexX);
      const vy = mapY(res.vertexY);
      ctx.strokeStyle = withAlpha(palette.inkMuted, 0.48);
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(vx, pRegion.top); ctx.lineTo(vx, pRegion.bottom); ctx.stroke();
      ctx.setLineDash([]);
      drawGlowingPoint(ctx, vx, vy, palette.primary, 5.2, palette);

      if (rc.handles && onDrag && Math.abs(res.a) <= 1e4) {
        rc.handles.push({
          id: 'quad-vtx',
          px: vx,
          py: vy,
          radius: 16,
          cursor: 'move',
          label: `顶点(${formatNum(res.vertexX, 2)}, ${formatNum(res.vertexY, 2)})`,
          onDrag: (px, py) => {
            const nh = invX(px);
            const nk = invY(py);
            if (Number.isFinite(nh) && Number.isFinite(nk)) {
              onDrag({ b: String(Number((-2 * res.a * nh).toFixed(2))), c: String(Number((res.a * nh * nh + nk).toFixed(2))) });
            }
          }
        });
        drawDragHandle(ctx, vx, vy, `顶点(${formatNum(res.vertexX, 2)},${formatNum(res.vertexY, 2)})`, palette.primary, palette, rc.activeHandleId === 'quad-vtx');
      }
    }

    if (res.kind !== 0) {
      const y0 = mapY(0);
      [res.re1, res.re2].forEach((rx) => drawGlowingPoint(ctx, mapX(rx), y0, palette.ok, 5.4, palette, clockSec));
    }
    ctx.restore();
    drawStageBadgeText(ctx, '实函数抛物线 y = ax² + bx + c（拖动顶点实时变根）', pRegion.left, pRegion.top - 22, palette.curve);
    if (hover && hover.px <= pRegion.right && !rc.activeHandleId) {
      drawCrosshair(ctx, pRegion, hover, palette, `x=${formatNum(invX(hover.px), 4)}  y=${formatNum(invY(hover.py), 4)}`);
    }
  }

  // Celestial Complex Plane ℂ Astrolabe
  if (data.viewMode === 'complex' || dual || !data.canPlotParabola) {
    const cRegion = dual
      ? { ...region, left: midSplitX + 24, width: region.right - (midSplitX + 24) }
      : region;
    const ext = Math.max(2, Math.abs(res.re1) * 1.4, Math.abs(res.re2) * 1.4, Math.abs(res.im1) * 1.4);
    const { mapX, mapY } = drawGridAndAxes(ctx, cRegion, -ext, ext, -ext, ext, palette, 'Re', 'Im');
    const ox = mapX(0);
    const oy = mapY(0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(cRegion.left, cRegion.top, cRegion.width, cRegion.height);
    ctx.clip();

    // Concentric astrolabe reference rings + radial compass ticks
    const maxR = Math.min(cRegion.width, cRegion.height) * 0.44;
    for (let k = 1; k <= 3; k++) {
      ctx.strokeStyle = withAlpha(palette.curve, 0.10);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(ox, oy, maxR * (k / 3), 0, TAU); ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const ang = (i * TAU) / 12;
      ctx.strokeStyle = withAlpha(palette.ink, 0.08);
      ctx.beginPath();
      ctx.moveTo(ox + Math.cos(ang) * maxR * 0.92, oy + Math.sin(ang) * maxR * 0.92);
      ctx.lineTo(ox + Math.cos(ang) * maxR, oy + Math.sin(ang) * maxR);
      ctx.stroke();
    }

    // Glowing modulus circle passing through |x₁|
    const modPx = Math.hypot(mapX(res.re1) - ox, mapY(res.im1) - oy);
    if (modPx > 4 && modPx < cRegion.width * 1.5) {
      ctx.strokeStyle = withAlpha(palette.primary, 0.34);
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(ox, oy, modPx, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Phase sector arc between Re axis and x₁
    if (res.kind === 0 && modPx > 14) {
      const ang1 = Math.atan2(mapY(res.im1) - oy, mapX(res.re1) - ox);
      ctx.fillStyle = withAlpha(palette.primary, 0.10);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, Math.min(46, modPx * 0.55), 0, ang1, ang1 < 0);
      ctx.closePath();
      ctx.fill();
    }

    if (res.kind === 0) {
      ctx.strokeStyle = withAlpha(palette.race, 0.65);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mapX(res.re1), mapY(res.im1));
      ctx.lineTo(mapX(res.re2), mapY(res.im2));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    [{ re: res.re1, im: res.im1, c: palette.primary }, { re: res.re2, im: res.im2, c: palette.ok }].forEach((rt, i) => {
      if (i === 1 && res.kind === 1) return;
      const px = mapX(rt.re);
      const py = mapY(rt.im);
      if (!palette.isPaper) {
        ctx.strokeStyle = withAlpha(rt.c, 0.28); ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
      }
      ctx.strokeStyle = withAlpha(rt.c, 0.92); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
      drawGlowingPoint(ctx, px, py, rt.c, 5.6, palette, clockSec);
    });
    ctx.restore();
    drawStageBadgeText(ctx, '复平面 ℂ 星盘与共轭根向量', cRegion.left, cRegion.top - 22, palette.primary);
  }
}

export function drawMatrix2D(
  rc: RenderContext,
  data: { response: MatrixBatchResponse; steps: MatrixStep[]; n: number; op: string; viewMode: 'geom' | 'trace'; inputA: string[]; inputB: string[] },
  onDragBasis?: (col: 0 | 1, vx: number, vy: number) => void
): void {
  const { ctx, w, h, palette, frameIndex, view, animPhase } = rc;
  drawBackground(ctx, w, h, palette);
  const res = data.response;
  const step = data.steps[Math.min(frameIndex, data.steps.length - 1)];

  if (res.rows === 2 && res.cols === 2 && data.viewMode === 'geom') {
    const region = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
    const vals = res.values.map(Number);
    const finite = vals.every(Number.isFinite);
    if (finite) {
      const [ta, tb, tc, td] = vals;
      const t = clamp(animPhase, 0, 1);
      const a = 1 + (ta - 1) * t;
      const b = tb * t;
      const c = tc * t;
      const d = 1 + (td - 1) * t;
      const maxAbs = Math.max(4, Math.abs(ta) + Math.abs(tb), Math.abs(tc) + Math.abs(td));
      const world = applyWorldZoom(-maxAbs, maxAbs, -maxAbs, maxAbs, view, region);
      const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', 'y');
      const tx = (x: number, y: number) => mapX(a * x + b * y);
      const ty = (x: number, y: number) => mapY(c * x + d * y);

      ctx.save();
      ctx.beginPath();
      ctx.rect(region.left, region.top, region.width, region.height);
      ctx.clip();

      // Ghosted orthogonal original reference grid behind warped space-time lattice
      const range = Math.ceil(maxAbs) + 4;
      ctx.strokeStyle = withAlpha(palette.ink, palette.isPaper ? 0.05 : 0.06);
      ctx.lineWidth = 1;
      for (let k = -range; k <= range; k++) {
        ctx.beginPath(); ctx.moveTo(mapX(k), region.top); ctx.lineTo(mapX(k), region.bottom); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(region.left, mapY(k)); ctx.lineTo(region.right, mapY(k)); ctx.stroke();
      }

      // Cosmic emerald edge-to-edge warped space-time lattice
      const latCol = palette.isPaper ? palette.curve : palette.ok;
      if (!palette.isPaper) {
        ctx.strokeStyle = withAlpha(latCol, 0.14);
        ctx.lineWidth = 4;
        for (let k = -range; k <= range; k++) {
          ctx.beginPath(); ctx.moveTo(tx(k, -range), ty(k, -range)); ctx.lineTo(tx(k, range), ty(k, range)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(tx(-range, k), ty(-range, k)); ctx.lineTo(tx(range, k), ty(range, k)); ctx.stroke();
        }
      }
      ctx.strokeStyle = withAlpha(latCol, palette.isPaper ? 0.30 : 0.48);
      ctx.lineWidth = 1.25;
      for (let k = -range; k <= range; k++) {
        ctx.beginPath(); ctx.moveTo(tx(k, -range), ty(k, -range)); ctx.lineTo(tx(k, range), ty(k, range)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tx(-range, k), ty(-range, k)); ctx.lineTo(tx(range, k), ty(range, k)); ctx.stroke();
      }

      // Luminous determinant parallelogram
      const detSign = res.hasDeterminant && res.determinant !== null && res.determinant < 0 ? palette.race : palette.primary;
      ctx.fillStyle = withAlpha(detSign, palette.isPaper ? 0.18 : 0.25);
      ctx.strokeStyle = withAlpha(detSign, 0.92);
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(tx(0, 0), ty(0, 0)); ctx.lineTo(tx(1, 0), ty(1, 0));
      ctx.lineTo(tx(1, 1), ty(1, 1)); ctx.lineTo(tx(0, 1), ty(0, 1));
      ctx.closePath(); ctx.fill(); ctx.stroke();

      const midX = (tx(0, 0) + tx(1, 1)) * 0.5;
      const midY = (ty(0, 0) + ty(1, 1)) * 0.5;
      if (res.hasDeterminant) {
        ctx.fillStyle = palette.ink;
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`det=${formatNum(res.determinant, 4)}`, midX, midY);
      }

      // Blazing basis laser swords e₁, e₂
      const ox = tx(0, 0);
      const oy = ty(0, 0);
      const drawVec = (vx: number, vy: number, color: string, lbl: string) => {
        const px = tx(vx, vy);
        const py = ty(vx, vy);
        if (!palette.isPaper) {
          ctx.strokeStyle = withAlpha(color, 0.34); ctx.lineWidth = 9;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
        }
        ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
        drawGlowingPoint(ctx, px, py, color, 5.2, palette);
        ctx.font = '700 11.5px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(lbl, px + 11, py - 11);
      };
      drawVec(1, 0, palette.primary, 'e₁');
      drawVec(0, 1, palette.race, 'e₂');
      ctx.restore();

      if (rc.handles && onDragBasis && (data.op === 'transpose' || data.op === 'power' || data.op === 'multiply')) {
        rc.handles.push({
          id: 'mat-e1', px: tx(1, 0), py: ty(1, 0), radius: 16, cursor: 'move',
          label: `e₁(${formatNum(ta, 2)},${formatNum(tc, 2)})`,
          onDrag: (px, py) => onDragBasis(0, Math.round(invX(px)), Math.round(invY(py)))
        });
        rc.handles.push({
          id: 'mat-e2', px: tx(0, 1), py: ty(0, 1), radius: 16, cursor: 'move',
          label: `e₂(${formatNum(tb, 2)},${formatNum(td, 2)})`,
          onDrag: (px, py) => onDragBasis(1, Math.round(invX(px)), Math.round(invY(py)))
        });
      }

      drawStageBadgeText(
        ctx,
        `时空晶格变换 I → M (t=${t.toFixed(2)})  det = ${res.hasDeterminant ? formatNum(res.determinant, 5) : '—'}  tr = ${res.trace ?? '—'}`,
        region.left,
        region.top - 22,
        palette.ok
      );
      return;
    }
  }

  // Exact Decimal Matrix Step Grid (2..6 order)
  const area = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
  const rows = res.rows;
  const cols = res.cols;
  const cellW = Math.min(130, Math.floor((area.width - 40) / cols));
  const cellH = Math.min(62, Math.floor((area.height - 130) / rows));
  const gridW = cellW * cols;
  const gridH = cellH * rows;
  const gx = (area.left + area.right - gridW) * 0.5;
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
      ctx.fillStyle = active ? withAlpha(palette.primary, 0.30) : palette.surface;
      ctx.strokeStyle = active ? palette.primary : palette.gridMajor;
      ctx.lineWidth = active ? 2 : 1;
      ctx.beginPath(); ctx.roundRect(x + 2, y + 2, cellW - 4, cellH - 4, 7); ctx.fill(); ctx.stroke();

      ctx.fillStyle = palette.ink;
      ctx.font = `500 ${val.length > 10 ? 10 : 12.5}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val.length > 15 ? val.slice(0, 14) + '…' : val, x + cellW * 0.5, y + cellH * 0.5);
    }
  }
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

function evalCubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const m = 1 - t;
  return m * m * m * p0 + 3 * m * m * t * p1 + 3 * m * t * t * p2 + t * t * t * p3;
}

export function drawBase(rc: RenderContext, res: RadixBatchResponse): void {
  const { ctx, w, h, palette, frameIndex, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const area = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
  const decLen = res.decodeSteps.length;
  const inDecode = frameIndex < decLen;
  const midX = (area.left + area.right) * 0.5;
  const midY = (area.top + area.bottom - 38) * 0.5 + 8;

  drawStageBadgeText(
    ctx,
    `光学进制棱镜 · (${res.input})_${res.inBase} → ${res.decimalValue}_10 → (${res.value})_${res.outBase}`,
    area.left,
    area.top - 22,
    palette.primary
  );

  const colW = Math.min(280, area.width * 0.34);
  const lx = Math.max(area.left + 8, midX - colW - 88);
  const rx = Math.min(area.right - colW - 8, midX + 88);
  const visibleDec = Math.min(res.decodeSteps.length, 10);
  const visibleEnc = Math.min(res.encodeSteps.length, 10);
  const maxRows = Math.max(1, Math.max(visibleDec, visibleEnc));
  const rowH = Math.min(36, Math.max(24, (area.height - 110) / maxRows));
  const startY = area.top + 38;
  const beadT = (clockSec * 0.85) % 1;

  ctx.save();
  // Glowing Bezier conduits + travelling photon beads!
  for (let i = 0; i < visibleDec; i++) {
    const y = startY + 26 + i * rowH + (rowH - 6) * 0.5;
    const active = i === frameIndex;
    const done = i <= frameIndex;
    ctx.strokeStyle = active ? palette.primary : done ? withAlpha(palette.primary, 0.38) : withAlpha(palette.gridMajor, 0.45);
    ctx.lineWidth = active ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(lx + colW, y);
    ctx.bezierCurveTo(lx + colW + 46, y, midX - 46, midY, midX, midY);
    ctx.stroke();
    if (active || (done && i % 2 === 0)) {
      const bx = evalCubicBezier(lx + colW, lx + colW + 46, midX - 46, midX, (beadT + i * 0.2) % 1);
      const by = evalCubicBezier(y, y, midY, midY, (beadT + i * 0.2) % 1);
      drawGlowingPoint(ctx, bx, by, palette.primary, active ? 3.8 : 2.6, palette);
    }
  }
  const encIdx = frameIndex - decLen;
  for (let i = 0; i < visibleEnc; i++) {
    const y = startY + 26 + i * rowH + (rowH - 6) * 0.5;
    const active = i === encIdx;
    const done = i <= encIdx;
    ctx.strokeStyle = active ? palette.curve : done ? withAlpha(palette.ok, 0.44) : withAlpha(palette.gridMajor, 0.45);
    ctx.lineWidth = active ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.bezierCurveTo(midX + 46, midY, rx - 46, y, rx, y);
    ctx.stroke();
    if (active || (done && i % 2 === 0)) {
      const bx = evalCubicBezier(midX, midX + 46, rx - 46, rx, (beadT + i * 0.17) % 1);
      const by = evalCubicBezier(midY, midY, y, y, (beadT + i * 0.17) % 1);
      drawGlowingPoint(ctx, bx, by, active ? palette.curve : palette.ok, active ? 3.8 : 2.6, palette);
    }
  }

  // Radiant Central Decimal Accumulator Reactor
  drawGlowingPoint(ctx, midX, midY, palette.ok, 32, palette, clockSec);
  ctx.fillStyle = palette.isPaper ? '#fff' : '#041018';
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BASE 10', midX, midY - 7);
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText(res.decimalValue.length > 9 ? res.decimalValue.slice(0, 8) + '…' : res.decimalValue, midX, midY + 8);

  ctx.font = '600 12px "Manrope", sans-serif';
  ctx.fillStyle = inDecode ? palette.primary : palette.ink2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`① 按权展开 (base ${res.inBase} → 10)`, lx, startY);

  for (let i = 0; i < visibleDec; i++) {
    const d = res.decodeSteps[i];
    const y = startY + 26 + i * rowH;
    const active = i === frameIndex;
    const done = i <= frameIndex;
    ctx.fillStyle = active ? withAlpha(palette.primary, 0.24) : done ? withAlpha(palette.primary, 0.09) : palette.surface;
    ctx.strokeStyle = active ? palette.primary : palette.gridMajor;
    ctx.lineWidth = active ? 1.8 : 1;
    ctx.beginPath(); ctx.roundRect(lx, y, colW, rowH - 6, 7); ctx.fill(); ctx.stroke();
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = done ? palette.ink : palette.inkMuted;
    ctx.textBaseline = 'middle';
    ctx.fillText(`'${d.digit}' (${d.digitValue}) · ${res.inBase}^${d.power}  →  ${d.runningDec}`, lx + 10, y + (rowH - 6) * 0.5);
  }

  ctx.font = '600 12px "Manrope", sans-serif';
  ctx.fillStyle = !inDecode ? palette.curve : palette.ink2;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`② 短除取余 (10 → base ${res.outBase})`, rx, startY);

  for (let i = 0; i < visibleEnc; i++) {
    const e = res.encodeSteps[i];
    const y = startY + 26 + i * rowH;
    const active = i === encIdx;
    const done = i <= encIdx;
    ctx.fillStyle = active ? withAlpha(palette.curve, 0.24) : done ? withAlpha(palette.ok, 0.1) : palette.surface;
    ctx.strokeStyle = active ? palette.curve : palette.gridMajor;
    ctx.lineWidth = active ? 1.8 : 1;
    ctx.beginPath(); ctx.roundRect(rx, y, colW, rowH - 6, 7); ctx.fill(); ctx.stroke();
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = done ? palette.ink : palette.inkMuted;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${e.dividend} ÷ ${e.base} = ${e.quotient} … 余 ${e.remainder} ('${e.digit}')`, rx + 10, y + (rowH - 6) * 0.5);
  }

  const by = area.bottom - 30;
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = withAlpha(palette.ok, 0.6);
  ctx.lineWidth = 1.5;
  const regW = Math.min(540, area.width * 0.8);
  ctx.beginPath(); ctx.roundRect(midX - regW * 0.5, by - 18, regW, 36, 9); ctx.fill(); ctx.stroke();
  ctx.font = '600 14.5px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.ok;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`逆序拼装结果：${res.value}`, midX, by);
  ctx.restore();
}

export function drawHighPrecision(
  rc: RenderContext,
  data: { response: BigBatchResponse; steps: BigIntStep[]; expression: string }
): void {
  const { ctx, w, h, palette, frameIndex, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const area = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
  const res = data.response;
  const activeStep = data.steps[Math.min(frameIndex, data.steps.length - 1)];
  const fmtLong = (s: string) => (s.length > 42 ? s.slice(0, 22) + ' … ' + s.slice(-15) : s);

  drawStageBadgeText(ctx, `Shunting-Yard 双栈归约引擎 · 步 ${activeStep.step}/${res.totalSteps}  (${res.digits} 位无损十进制整数)`, area.left, area.top - 22, palette.primary);

  ctx.save();
  const wide = area.width >= 560;
  const forgeW = Math.min(440, wide ? area.width * 0.52 : area.width - 16);
  const towerW = wide ? Math.min(138, (area.width - forgeW - 56) * 0.5) : 0;
  const cx = (w - forgeW) * 0.5;
  const cy = area.top + 16;
  const cardH = 148;

  if (wide && towerW > 70) {
    const tx = cx - towerW - 18;
    ctx.font = '600 10.5px "Manrope", sans-serif';
    ctx.fillStyle = palette.curve;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`值栈 (${activeStep.valueStackSize})`, tx + towerW * 0.5, cy);
    const vCount = Math.min(activeStep.valueStackSize, 5);
    for (let i = 0; i < vCount; i++) {
      const by = cy + cardH - (i + 1) * 23;
      ctx.fillStyle = withAlpha(palette.curve, 0.16 + (i / Math.max(1, vCount)) * 0.16);
      ctx.strokeStyle = withAlpha(palette.curve, 0.78);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(tx, by, towerW, 19, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = palette.ink;
      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(i === vCount - 1 ? fmtLong(activeStep.result).slice(0, 14) : `slot #${i + 1}`, tx + towerW * 0.5, by + 9.5);
    }

    const ox = cx + forgeW + 18;
    ctx.font = '600 10.5px "Manrope", sans-serif';
    ctx.fillStyle = palette.primary;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`符号栈 (${activeStep.opStackSize})`, ox + towerW * 0.5, cy);
    const oCount = Math.min(activeStep.opStackSize, 5);
    for (let i = 0; i < oCount; i++) {
      const by = cy + cardH - (i + 1) * 23;
      ctx.fillStyle = withAlpha(palette.primary, 0.18 + (i / Math.max(1, oCount)) * 0.18);
      ctx.strokeStyle = withAlpha(palette.primary, 0.82);
      ctx.beginPath(); ctx.roundRect(ox, by, towerW, 19, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = palette.ink;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(i === oCount - 1 ? activeStep.op : 'op', ox + towerW * 0.5, by + 9.5);
    }
  }

  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = withAlpha(palette.primary, 0.5);
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(cx, cy, forgeW, cardH, 12); ctx.fill(); ctx.stroke();

  const orbX = cx + forgeW - 44;
  const orbY = cy + 44;
  drawGlowingPoint(ctx, orbX, orbY, palette.primary, 18, palette, clockSec);
  ctx.fillStyle = palette.isPaper ? '#fff' : '#0b0e14';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(activeStep.op.length > 3 ? activeStep.op.slice(0, 2) : activeStep.op, orbX, orbY + 1);

  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = '600 11px "Manrope", sans-serif';
  ctx.fillStyle = palette.primary;
  ctx.fillText(`当前规约 · ${activeStep.op}`, cx + 18, cy + 16);

  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.ink2;
  ctx.fillText(`L: ${activeStep.left ? fmtLong(activeStep.left) : '(一元运算)'}`, cx + 18, cy + 42);
  ctx.fillText(`R: ${fmtLong(activeStep.right)}`, cx + 18, cy + 64);

  ctx.strokeStyle = palette.border;
  ctx.beginPath(); ctx.moveTo(cx + 18, cy + 92); ctx.lineTo(cx + forgeW - 18, cy + 92); ctx.stroke();

  ctx.fillStyle = palette.ok;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(`= ${fmtLong(activeStep.result)}`, cx + 18, cy + 106);

  const histW = wide ? forgeW + towerW * 2 + 36 : forgeW;
  const histX = (w - histW) * 0.5;
  const histTop = cy + cardH + 20;
  const histH = Math.max(66, area.bottom - histTop - 60);
  const visible = Math.min(data.steps.length, Math.max(1, Math.floor(histH / 25)));
  const startIdx = Math.max(0, Math.min(frameIndex - Math.floor(visible * 0.5), data.steps.length - visible));

  for (let k = 0; k < visible; k++) {
    const idx = startIdx + k;
    const st = data.steps[idx];
    const y = histTop + k * 24;
    const active = idx === frameIndex;
    ctx.fillStyle = active ? withAlpha(palette.primary, 0.22) : withAlpha(palette.ink, 0.03);
    ctx.beginPath(); ctx.roundRect(histX, y, histW, 20, 4); ctx.fill();
    if (active) {
      ctx.strokeStyle = withAlpha(palette.primary, 0.65); ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = active ? palette.ink : palette.ink2;
    ctx.textBaseline = 'middle';
    const preview = st.result.length > 52 ? st.result.slice(0, 50) + '…' : st.result;
    ctx.fillText(`#${String(st.step).padStart(2, '0')}  [${st.op.padEnd(6, ' ')}]  →  ${preview}`, histX + 12, y + 10);
  }

  const tapeY = area.bottom - 44;
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '600 10.5px "Manrope", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(`最终精确十进制串（共 ${res.digits} 位，四位分组）`, histX, tapeY);
  const grouped = groupBigDigits(res.value);
  ctx.fillStyle = palette.ok;
  ctx.font = '600 13.5px "JetBrains Mono", monospace';
  ctx.fillText(grouped.length > 70 ? grouped.slice(0, 68) + '…' : grouped, histX, tapeY + 19);
  ctx.restore();
}
