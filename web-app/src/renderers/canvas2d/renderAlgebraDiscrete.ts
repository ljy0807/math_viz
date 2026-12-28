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
      const drawEqLine = () => {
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
      };
      if (!palette.isPaper) {
        ctx.strokeStyle = withAlpha(colors[i], 0.28);
        ctx.lineWidth = 7;
        drawEqLine();
        ctx.stroke();
      }
      ctx.strokeStyle = colors[i];
      ctx.lineWidth = 2.4;
      drawEqLine();
      ctx.stroke();
    }

    drawGlowingPoint(ctx, mapX(sx), mapY(sy), palette.ok, 5.4, palette, clockSec);
    ctx.restore();

    drawStageBadgeText(
      ctx,
      `交点解 x* = (${formatNum(sx, 7)}, ${formatNum(sy, 7)})  相对残差 ${formatNum(res.relativeResidual, 2)}`,
      region.left,
      region.top - 22,
      palette.ok
    );
    if (hover) drawCrosshair(ctx, region, hover, palette, `x₁=${formatNum(invX(hover.px), 4)}  x₂=${formatNum(invY(hover.py), 4)}`);
    return;
  }

  // Augmented matrix heatmap & elimination stepper with glowing curved row-operation transfer arc!
  const n = res.n;
  const cols = n + 1;
  const area = getSafePlotRegion(w, h, rc.zen);
  const cellW = Math.min(118, Math.floor((area.width - 96) / cols));
  const cellH = Math.min(64, Math.floor((area.height - 96) / n));
  const gridW = cellW * cols + 14;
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
        const isTargetRow = (step.phase === 'eliminate' || step.phase === 'swap') && step.targetRow === i;

        const intensity = val !== null && Number.isFinite(val) ? clamp(Math.abs(val) / maxMag, 0, 1) : 0;
        ctx.fillStyle = isPivot
          ? withAlpha(palette.primary, 0.30)
          : isTargetRow
            ? withAlpha(palette.curve, 0.18)
            : withAlpha(palette.ink, 0.025 + intensity * 0.075);
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, cellW - 4, cellH - 4, 6);
        ctx.fill();
        ctx.strokeStyle = isPivot ? palette.primary : isTargetRow ? withAlpha(palette.curve, 0.72) : palette.gridMajor;
        ctx.lineWidth = isPivot ? 2 : 1;
        ctx.stroke();

        ctx.fillStyle = val === 0 ? palette.inkMuted : palette.ink;
        ctx.font = `500 ${n >= 5 ? 11 : 13}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatNum(val, n >= 5 ? 4 : 6), x + cellW * 0.5, y + cellH * 0.5);
      }
    }

    // Glowing curved arc connecting pivotRow -> targetRow on eliminate/swap
    if ((step.phase === 'eliminate' || step.phase === 'swap') && step.pivotRow >= 0 && step.targetRow >= 0 && step.pivotRow !== step.targetRow) {
      const py1 = gy + step.pivotRow * cellH + cellH * 0.5;
      const py2 = gy + step.targetRow * cellH + cellH * 0.5;
      const arcX = gx - 10;
      const arcW = Math.min(46, Math.abs(py2 - py1) * 0.45 + 18);
      ctx.strokeStyle = step.phase === 'swap' ? palette.primary : palette.curve;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(arcX, py1);
      ctx.bezierCurveTo(arcX - arcW, py1, arcX - arcW, py2, arcX, py2);
      ctx.stroke();
      ctx.fillStyle = step.phase === 'swap' ? palette.primary : palette.curve;
      ctx.beginPath();
      ctx.arc(arcX, py2, 3.5, 0, TAU);
      ctx.fill();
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
      const txt = step.partialX.map((v, idx) => `x${idx + 1}=${v === null ? '?' : formatNum(v, 5)}`).join('   ');
      ctx.fillText(txt, gx + gridW * 0.5, sy);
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
  const region = getSafePlotRegion(w, h, rc.zen);
  const dual = data.viewMode === 'both' && data.canPlotParabola && w >= 720;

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

    drawCurveF64(ctx, curve, mapX, mapY, palette.curve, 2.5, !palette.isPaper);

    // Axis of symmetry & draggable vertex handle (adjusts b and c LIVE!)
    if (res.vertexFinite && res.vertexX !== null && res.vertexY !== null) {
      const vx = mapX(res.vertexX);
      const vy = mapY(res.vertexY);
      ctx.strokeStyle = withAlpha(palette.inkMuted, 0.48);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(vx, pRegion.top);
      ctx.lineTo(vx, pRegion.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      drawGlowingPoint(ctx, vx, vy, palette.primary, 5, palette);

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
              const nb = -2 * res.a * nh;
              const nc = res.a * nh * nh + nk;
              onDrag({ b: String(Number(nb.toFixed(2))), c: String(Number(nc.toFixed(2))) });
            }
          }
        });
        drawDragHandle(ctx, vx, vy, `顶点(${formatNum(res.vertexX, 2)},${formatNum(res.vertexY, 2)})`, palette.primary, palette, rc.activeHandleId === 'quad-vtx');
      }
    }

    if (res.kind !== 0) {
      const y0 = mapY(0);
      [res.re1, res.re2].forEach((rx) => {
        drawGlowingPoint(ctx, mapX(rx), y0, palette.ok, 5.2, palette, clockSec);
      });
    }
    ctx.restore();
    drawStageBadgeText(ctx, '实函数抛物线 y = ax² + bx + c（拖动顶点实时变根）', pRegion.left, pRegion.top - 22, palette.curve);
    if (hover && hover.px <= pRegion.right && !rc.activeHandleId) {
      drawCrosshair(ctx, pRegion, hover, palette, `x=${formatNum(invX(hover.px), 4)}  y=${formatNum(invY(hover.py), 4)}`);
    }
  }

  // Right: Polar-augmented Complex Plane ℂ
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

    // Polar modulus circle passing through |x₁|
    const modPx = Math.hypot(mapX(res.re1) - ox, mapY(res.im1) - oy);
    if (modPx > 4 && modPx < cRegion.width * 1.5) {
      ctx.strokeStyle = withAlpha(palette.primary, 0.2);
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(ox, oy, modPx, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (res.kind === 0) {
      ctx.strokeStyle = withAlpha(palette.race, 0.55);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mapX(res.re1), mapY(res.im1));
      ctx.lineTo(mapX(res.re2), mapY(res.im2));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const roots = [
      { re: res.re1, im: res.im1, c: palette.primary },
      { re: res.re2, im: res.im2, c: palette.ok }
    ];
    roots.forEach((rt, i) => {
      if (i === 1 && res.kind === 1) return;
      const px = mapX(rt.re);
      const py = mapY(rt.im);
      if (!palette.isPaper) {
        ctx.strokeStyle = withAlpha(rt.c, 0.25);
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
      }
      ctx.strokeStyle = withAlpha(rt.c, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
      drawGlowingPoint(ctx, px, py, rt.c, 5.4, palette, clockSec);
    });
    ctx.restore();
    drawStageBadgeText(ctx, '复平面 ℂ 共轭根向量与模圆', cRegion.left, cRegion.top - 22, palette.primary);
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
    const region = getSafePlotRegion(w, h, rc.zen);
    const vals = res.values.map(Number);
    const finite = vals.every(Number.isFinite);
    if (finite) {
      const [ta, tb, tc, td] = vals;
      const t = clamp(animPhase, 0, 1);
      const a = 1 + (ta - 1) * t;
      const b = tb * t;
      const c = tc * t;
      const d = 1 + (td - 1) * t;
      const maxAbs = Math.max(3.5, Math.abs(ta) + Math.abs(tb), Math.abs(tc) + Math.abs(td));
      const world = applyWorldZoom(-maxAbs, maxAbs, -maxAbs, maxAbs, view, region);
      const { mapX, mapY, invX, invY } = drawGridAndAxes(ctx, region, world.xmin, world.xmax, world.ymin, world.ymax, palette, 'x', 'y');
      const tx = (x: number, y: number) => mapX(a * x + b * y);
      const ty = (x: number, y: number) => mapY(c * x + d * y);

      ctx.save();
      ctx.beginPath();
      ctx.rect(region.left, region.top, region.width, region.height);
      ctx.clip();

      const range = Math.ceil(maxAbs);
      ctx.strokeStyle = withAlpha(palette.curve, palette.isPaper ? 0.25 : 0.28);
      ctx.lineWidth = 1.1;
      for (let k = -range; k <= range; k++) {
        ctx.beginPath();
        ctx.moveTo(tx(k, -range), ty(k, -range));
        ctx.lineTo(tx(k, range), ty(k, range));
        ctx.moveTo(tx(-range, k), ty(-range, k));
        ctx.lineTo(tx(range, k), ty(range, k));
        ctx.stroke();
      }

      const detSign = res.hasDeterminant && res.determinant !== null && res.determinant < 0 ? palette.race : palette.primary;
      ctx.fillStyle = withAlpha(detSign, palette.isPaper ? 0.16 : 0.22);
      ctx.strokeStyle = withAlpha(detSign, 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx(0, 0), ty(0, 0));
      ctx.lineTo(tx(1, 0), ty(1, 0));
      ctx.lineTo(tx(1, 1), ty(1, 1));
      ctx.lineTo(tx(0, 1), ty(0, 1));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Centered determinant area label
      const midX = (tx(0, 0) + tx(1, 1)) * 0.5;
      const midY = (ty(0, 0) + ty(1, 1)) * 0.5;
      if (res.hasDeterminant) {
        ctx.fillStyle = palette.ink;
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`det=${formatNum(res.determinant, 4)}`, midX, midY);
      }

      const ox = tx(0, 0);
      const oy = ty(0, 0);
      const drawVec = (vx: number, vy: number, color: string, lbl: string) => {
        const px = tx(vx, vy);
        const py = ty(vx, vy);
        if (!palette.isPaper) {
          ctx.strokeStyle = withAlpha(color, 0.28);
          ctx.lineWidth = 7;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
        drawGlowingPoint(ctx, px, py, color, 4.8, palette);
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(lbl, px + 10, py - 10);
      };
      drawVec(1, 0, palette.primary, 'e₁');
      drawVec(0, 1, palette.race, 'e₂');
      ctx.restore();

      if (rc.handles && onDragBasis && (data.op === 'transpose' || data.op === 'power' || data.op === 'multiply')) {
        const e1x = tx(1, 0), e1y = ty(1, 0);
        const e2x = tx(0, 1), e2y = ty(0, 1);
        rc.handles.push({
          id: 'mat-e1',
          px: e1x,
          py: e1y,
          radius: 16,
          cursor: 'move',
          label: `e₁(${formatNum(ta, 2)},${formatNum(tc, 2)})`,
          onDrag: (px, py) => onDragBasis(0, Math.round(invX(px)), Math.round(invY(py)))
        });
        rc.handles.push({
          id: 'mat-e2',
          px: e2x,
          py: e2y,
          radius: 16,
          cursor: 'move',
          label: `e₂(${formatNum(tb, 2)},${formatNum(td, 2)})`,
          onDrag: (px, py) => onDragBasis(1, Math.round(invX(px)), Math.round(invY(py)))
        });
      }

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

  // Exact Decimal Matrix Step Grid (2..6 order)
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
      ctx.fillStyle = active ? withAlpha(palette.primary, 0.28) : palette.surface;
      ctx.strokeStyle = active ? palette.primary : palette.gridMajor;
      ctx.lineWidth = active ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, cellW - 4, cellH - 4, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.ink;
      ctx.font = `500 ${val.length > 10 ? 10 : 12.5}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const shown = val.length > 15 ? val.slice(0, 14) + '…' : val;
      ctx.fillText(shown, x + cellW * 0.5, y + cellH * 0.5);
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

export function drawBase(rc: RenderContext, res: RadixBatchResponse): void {
  const { ctx, w, h, palette, frameIndex, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const area = getSafePlotRegion(w, h, rc.zen);
  const decLen = res.decodeSteps.length;
  const inDecode = frameIndex < decLen;
  const midX = w * 0.5;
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

  ctx.save();
  // Glowing Bezier energy conduits from decode nodes -> central decimal core -> encode nodes
  for (let i = 0; i < visibleDec; i++) {
    const y = startY + 26 + i * rowH + (rowH - 6) * 0.5;
    const active = i === frameIndex;
    const done = i <= frameIndex;
    ctx.strokeStyle = active ? palette.primary : done ? withAlpha(palette.primary, 0.34) : withAlpha(palette.gridMajor, 0.45);
    ctx.lineWidth = active ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(lx + colW, y);
    ctx.bezierCurveTo(lx + colW + 46, y, midX - 46, midY, midX, midY);
    ctx.stroke();
  }
  const encIdx = frameIndex - decLen;
  for (let i = 0; i < visibleEnc; i++) {
    const y = startY + 26 + i * rowH + (rowH - 6) * 0.5;
    const active = i === encIdx;
    const done = i <= encIdx;
    ctx.strokeStyle = active ? palette.curve : done ? withAlpha(palette.ok, 0.4) : withAlpha(palette.gridMajor, 0.45);
    ctx.lineWidth = active ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.bezierCurveTo(midX + 46, midY, rx - 46, y, rx, y);
    ctx.stroke();
  }

  // Central Decimal Accumulator Core
  drawGlowingPoint(ctx, midX, midY, palette.ok, 30, palette, clockSec);
  ctx.fillStyle = palette.isPaper ? '#fff' : '#05080f';
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BASE 10', midX, midY - 7);
  const dPreview = res.decimalValue.length > 9 ? res.decimalValue.slice(0, 8) + '…' : res.decimalValue;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText(dPreview, midX, midY + 8);

  // Left: Weighted positional expansion nodes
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
    ctx.fillStyle = active ? withAlpha(palette.primary, 0.24) : done ? withAlpha(palette.primary, 0.08) : palette.surface;
    ctx.strokeStyle = active ? palette.primary : palette.gridMajor;
    ctx.lineWidth = active ? 1.8 : 1;
    ctx.beginPath();
    ctx.roundRect(lx, y, colW, rowH - 6, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = done ? palette.ink : palette.inkMuted;
    ctx.textBaseline = 'middle';
    ctx.fillText(`'${d.digit}' (${d.digitValue}) · ${res.inBase}^${d.power}  →  ${d.runningDec}`, lx + 10, y + (rowH - 6) * 0.5);
  }

  // Right: Division-by-radix remainder cascade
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
    ctx.beginPath();
    ctx.roundRect(rx, y, colW, rowH - 6, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = done ? palette.ink : palette.inkMuted;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${e.dividend} ÷ ${e.base} = ${e.quotient} … 余 ${e.remainder} ('${e.digit}')`, rx + 10, y + (rowH - 6) * 0.5);
  }

  // Bottom output register tape
  const by = area.bottom - 30;
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = withAlpha(palette.ok, 0.55);
  ctx.lineWidth = 1.4;
  const regW = Math.min(540, area.width * 0.8);
  ctx.beginPath();
  ctx.roundRect(midX - regW * 0.5, by - 18, regW, 36, 8);
  ctx.fill();
  ctx.stroke();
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
  const area = getSafePlotRegion(w, h, rc.zen);
  const res = data.response;
  const activeStep = data.steps[Math.min(frameIndex, data.steps.length - 1)];
  const fmtLong = (s: string) => (s.length > 42 ? s.slice(0, 22) + ' … ' + s.slice(-15) : s);

  drawStageBadgeText(
    ctx,
    `Shunting-Yard 双栈归约引擎 · 步 ${activeStep.step}/${res.totalSteps}  (${res.digits} 位无损十进制整数)`,
    area.left,
    area.top - 22,
    palette.primary
  );

  ctx.save();
  // Animated Dual-Stack Forge layout (desktop) / compact card (narrow)
  const wide = area.width >= 560;
  const forgeW = Math.min(440, wide ? area.width * 0.52 : area.width - 16);
  const towerW = wide ? Math.min(138, (area.width - forgeW - 56) * 0.5) : 0;
  const cx = (w - forgeW) * 0.5;
  const cy = area.top + 16;
  const cardH = 148;

  // Left tower: Value Stack blocks
  if (wide && towerW > 70) {
    const tx = cx - towerW - 18;
    ctx.font = '600 10.5px "Manrope", sans-serif';
    ctx.fillStyle = palette.curve;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`值栈 (${activeStep.valueStackSize})`, tx + towerW * 0.5, cy);
    const vCount = Math.min(activeStep.valueStackSize, 5);
    for (let i = 0; i < vCount; i++) {
      const by = cy + cardH - (i + 1) * 23;
      ctx.fillStyle = withAlpha(palette.curve, 0.14 + (i / Math.max(1, vCount)) * 0.16);
      ctx.strokeStyle = withAlpha(palette.curve, 0.72);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(tx, by, towerW, 19, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.ink;
      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(i === vCount - 1 ? fmtLong(activeStep.result).slice(0, 14) : `slot #${i + 1}`, tx + towerW * 0.5, by + 9.5);
    }

    // Right tower: Operator Stack blocks
    const ox = cx + forgeW + 18;
    ctx.font = '600 10.5px "Manrope", sans-serif';
    ctx.fillStyle = palette.primary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`符号栈 (${activeStep.opStackSize})`, ox + towerW * 0.5, cy);
    const oCount = Math.min(activeStep.opStackSize, 5);
    for (let i = 0; i < oCount; i++) {
      const by = cy + cardH - (i + 1) * 23;
      ctx.fillStyle = withAlpha(palette.primary, 0.16 + (i / Math.max(1, oCount)) * 0.18);
      ctx.strokeStyle = withAlpha(palette.primary, 0.78);
      ctx.beginPath();
      ctx.roundRect(ox, by, towerW, 19, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.ink;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(i === oCount - 1 ? activeStep.op : 'op', ox + towerW * 0.5, by + 9.5);
    }
  }

  // Central Luminous Reduction Forge Card
  ctx.fillStyle = palette.surface;
  ctx.strokeStyle = withAlpha(palette.primary, 0.45);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx, cy, forgeW, cardH, 12);
  ctx.fill();
  ctx.stroke();

  // Operator energy orb
  const orbX = cx + forgeW - 44;
  const orbY = cy + 44;
  drawGlowingPoint(ctx, orbX, orbY, palette.primary, 18, palette, clockSec);
  ctx.fillStyle = palette.isPaper ? '#fff' : '#0b0e14';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(activeStep.op.length > 3 ? activeStep.op.slice(0, 2) : activeStep.op, orbX, orbY + 1);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '600 11px "Manrope", sans-serif';
  ctx.fillStyle = palette.primary;
  ctx.fillText(`当前规约 · ${activeStep.op}`, cx + 18, cy + 16);

  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.ink2;
  ctx.fillText(`L: ${activeStep.left ? fmtLong(activeStep.left) : '(一元运算)'}`, cx + 18, cy + 42);
  ctx.fillText(`R: ${fmtLong(activeStep.right)}`, cx + 18, cy + 64);

  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.moveTo(cx + 18, cy + 92);
  ctx.lineTo(cx + forgeW - 18, cy + 92);
  ctx.stroke();

  ctx.fillStyle = palette.ok;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(`= ${fmtLong(activeStep.result)}`, cx + 18, cy + 106);

  // Recent reduction history timeline bars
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
    ctx.fillStyle = active ? withAlpha(palette.primary, 0.2) : withAlpha(palette.ink, 0.028);
    ctx.beginPath();
    ctx.roundRect(histX, y, histW, 20, 4);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = withAlpha(palette.primary, 0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = active ? palette.ink : palette.ink2;
    ctx.textBaseline = 'middle';
    const preview = st.result.length > 52 ? st.result.slice(0, 50) + '…' : st.result;
    ctx.fillText(`#${String(st.step).padStart(2, '0')}  [${st.op.padEnd(6, ' ')}]  →  ${preview}`, histX + 12, y + 10);
  }

  // Final grouped digit tape cleanly inside safe area bottom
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
