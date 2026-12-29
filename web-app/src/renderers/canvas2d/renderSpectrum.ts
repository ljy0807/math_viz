import type { EBatchResponse, PiBatchResponse } from '../../types/math';
import { clamp, formatNum, withAlpha } from '../../utils/format';
import {
  drawBackground,
  drawCrosshair,
  drawGlowingPoint,
  drawGridAndAxes,
  drawStageBadgeText,
  getSafePlotRegion,
  type RenderContext
} from './primitives';

const TAU = Math.PI * 2;

export function drawPi(
  rc: RenderContext,
  data: { response: PiBatchResponse; method: 'race' | 'circle' | 'leibniz' }
): void {
  const { ctx, w, h, palette, frameIndex, view, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const { response: res, method } = data;
  const isMobile = w < 720;
  const isRaceSideBySide = method === 'race' && !isMobile;
  const isRaceStacked = method === 'race' && isMobile;

  const showCircle = method === 'circle' || method === 'race';
  const showLeibniz = method === 'leibniz' || method === 'race';
  const iL = rc.insetLeft ?? 0;
  const iR = rc.insetRight ?? 0;
  const safeBottom = isMobile ? h - 162 : rc.zen ? h - 136 : h - 226;
  const safeTop = rc.zen ? 64 : 84;
  const availW = w - iL - iR;

  if (showCircle) {
    const cf = res.inscribed[Math.min(frameIndex, res.inscribed.length - 1)];
    const n = cf.n;
    const panelLeft = isMobile ? 16 : iL + 16;
    const panelRight = isRaceSideBySide ? iL + availW * 0.46 : w - iR - 18;
    const panelTop = safeTop + 26;
    const panelBottom = isRaceStacked ? Math.round((safeTop + safeBottom) * 0.5) - 6 : safeBottom;
    const cx = (panelLeft + panelRight) * 0.5 + view.panX * 0.4;
    const cy = (panelTop + panelBottom) * 0.5 + view.panY * 0.4;
    const baseR = Math.min((panelRight - panelLeft) * 0.37, (panelBottom - panelTop) * 0.43);
    const radius = clamp(baseR * view.zoom, 36, Math.min(availW, h) * 0.85);

    ctx.save();
    if (!palette.isPaper) {
      const aura = ctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius * 1.38);
      aura.addColorStop(0, withAlpha(palette.primary, 0.16));
      aura.addColorStop(0.6, withAlpha(palette.curve, 0.08));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(cx, cy, radius * 1.38, 0, TAU); ctx.fill();
    }

    for (let k = 1; k <= 3; k++) {
      ctx.strokeStyle = palette.gridMinor;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, radius * (0.33 * k), 0, TAU); ctx.stroke();
    }

    if (!palette.isPaper) {
      ctx.strokeStyle = withAlpha(palette.curve, 0.30);
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = palette.curve;
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.stroke();

    const drawSides = Math.min(n, 360);
    ctx.beginPath();
    for (let i = 0; i < drawSides; i++) {
      const a = -Math.PI / 2 + (i * TAU) / drawSides;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const polyFill = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    polyFill.addColorStop(0, withAlpha(palette.primary, palette.isPaper ? 0.04 : 0.07));
    polyFill.addColorStop(1, withAlpha(palette.primary, palette.isPaper ? 0.15 : 0.24));
    ctx.fillStyle = polyFill;
    ctx.fill();
    if (!palette.isPaper) {
      ctx.strokeStyle = withAlpha(palette.primary, 0.30);
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    const a0 = -Math.PI / 2;
    const a1 = a0 + TAU / Math.min(n, 360);
    ctx.fillStyle = withAlpha(palette.ok, palette.isPaper ? 0.22 : 0.32);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius);
    ctx.lineTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius);
    ctx.closePath();
    ctx.fill();

    const spokes = Math.min(n, 48);
    ctx.strokeStyle = withAlpha(palette.primary, 0.28);
    ctx.lineWidth = 1;
    for (let i = 0; i < spokes; i++) {
      const idx = n <= 48 ? i : Math.round((i * n) / spokes);
      const a = -Math.PI / 2 + (idx * TAU) / n;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius); ctx.stroke();
    }

    // Precision astronomical degree dial ticks around the unit circle
    ctx.strokeStyle = withAlpha(palette.curve, palette.isPaper ? 0.25 : 0.32);
    for (let deg = 0; deg < 72; deg++) {
      const a = (deg * TAU) / 72;
      const major = deg % 6 === 0;
      ctx.lineWidth = major ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (radius + 4), cy + Math.sin(a) * (radius + 4));
      ctx.lineTo(cx + Math.cos(a) * (radius + (major ? 11 : 7)), cy + Math.sin(a) * (radius + (major ? 11 : 7)));
      ctx.stroke();
    }

    drawGlowingPoint(ctx, cx, cy, palette.ink, 3.2, palette);

    // Traveling glowing perimeter photon bead along the circumscribed circle
    const orbAng = -Math.PI / 2 + (clockSec * 0.85) % TAU;
    drawGlowingPoint(ctx, cx + Math.cos(orbAng) * radius, cy + Math.sin(orbAng) * radius, palette.curve, 3.2, palette);

    if (n <= 48) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i * TAU) / n;
        ctx.fillStyle = palette.primary;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, n <= 12 ? 3.5 : 2.3, 0, TAU); ctx.fill();
      }
    }

    // Circular Refractive Glass Optical Loupe Lens magnifying chord-arc gap ε
    if (!isMobile) {
      const loupeR = 46;
      const lx = panelLeft + loupeR + 10;
      const ly = safeTop + loupeR + 28;
      const apexX = cx;
      const apexY = cy - radius;
      ctx.save();
      ctx.strokeStyle = withAlpha(palette.curve, 0.34);
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lx + loupeR * 0.72, ly - loupeR * 0.35); ctx.lineTo(apexX, apexY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.beginPath(); ctx.arc(lx, ly, loupeR, 0, TAU);
      ctx.fillStyle = palette.isPaper ? 'rgba(255,255,255,0.94)' : 'rgba(6,15,34,0.9)';
      ctx.fill();
      ctx.clip();

      const sagittaRatio = clamp((1 - Math.cos(Math.PI / n)) * 420, 2.5, 16);
      const midY = ly - 14;
      ctx.strokeStyle = palette.curve; ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(lx - loupeR, midY + sagittaRatio);
      ctx.quadraticCurveTo(lx, midY - sagittaRatio * 0.9, lx + loupeR, midY + sagittaRatio);
      ctx.stroke();

      ctx.strokeStyle = palette.primary; ctx.lineWidth = 2.3;
      ctx.beginPath(); ctx.moveTo(lx - loupeR + 6, midY + sagittaRatio * 0.9); ctx.lineTo(lx + loupeR - 6, midY + sagittaRatio * 0.9); ctx.stroke();

      // Refractive lens sheen
      const sheen = ctx.createRadialGradient(lx - 14, ly - 18, 2, lx, ly, loupeR);
      sheen.addColorStop(0, palette.isPaper ? 'rgba(255,255,255,0.65)' : 'rgba(130,220,255,0.18)');
      sheen.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sheen; ctx.fillRect(lx - loupeR, ly - loupeR, loupeR * 2, loupeR * 2);

      ctx.fillStyle = palette.inkMuted;
      ctx.font = '500 8.5px "Manrope", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('弦弧放大镜', lx, ly + 19);
      ctx.font = '600 9.5px "JetBrains Mono", monospace'; ctx.fillStyle = palette.primary;
      ctx.fillText(`ε=${formatNum(cf.absError, 2)}`, lx, ly + 31);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = withAlpha(palette.curve, 0.72);
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(lx, ly, loupeR, 0, TAU); ctx.stroke();
      ctx.strokeStyle = withAlpha(palette.primary, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(lx, ly, loupeR + 4, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    drawStageBadgeText(
      ctx,
      isMobile
        ? `正 ${n} 边形  π≈${formatNum(cf.value, 5)}`
        : `割圆术 · 内接正 ${n} 边形  π ≈ ${formatNum(cf.value, 9)}`,
      panelLeft + (isMobile ? 0 : 8),
      safeTop - (isMobile ? 10 : 0),
      palette.primary
    );
    ctx.restore();
  }

  if (showLeibniz) {
    const lfIdx = Math.min(frameIndex, res.leibniz.length - 1);
    const fullRegion = getSafePlotRegion(w, h, rc.zen, iL, iR);
    const region = isRaceSideBySide
      ? {
          left: Math.round(iL + availW * 0.50),
          right: w - iR - 26,
          top: fullRegion.top,
          bottom: fullRegion.bottom,
          width: Math.max(200, w - iR - 26 - Math.round(iL + availW * 0.50)),
          height: Math.max(170, fullRegion.bottom - fullRegion.top)
        }
      : isRaceStacked
        ? {
            left: 44,
            right: w - 18,
            top: Math.round((safeTop + safeBottom) * 0.5) + 28,
            bottom: safeBottom - 16,
            width: Math.max(180, w - 62),
            height: Math.max(120, safeBottom - 16 - (Math.round((safeTop + safeBottom) * 0.5) + 28))
          }
        : fullRegion;

    if (isRaceSideBySide) {
      ctx.strokeStyle = palette.gridMajor; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(iL + availW * 0.475), region.top); ctx.lineTo(Math.round(iL + availW * 0.475), region.bottom); ctx.stroke();
    }

    const ref = res.exactPi;
    const vals = res.leibniz.map(f => f.value);
    const ymin = Math.min(...vals, ref) - 0.08;
    const ymax = Math.max(...vals, ref) + 0.08;
    const len = res.leibniz.length;
    const { mapX, mapY } = drawGridAndAxes(ctx, region, 0, Math.max(1, len - 1), ymin, ymax, palette, '采样档位', '近似值');

    const refY = mapY(ref);
    ctx.save();
    ctx.strokeStyle = palette.ok; ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(region.left, refY); ctx.lineTo(region.right, refY); ctx.stroke();
    ctx.setLineDash([]);
    drawStageBadgeText(ctx, `π = ${formatNum(ref, 10)}`, region.right - 6, refY - 17, palette.ok, 'right');

    ctx.beginPath();
    ctx.moveTo(mapX(0), refY);
    for (let i = 0; i <= lfIdx; i++) ctx.lineTo(mapX(i), mapY(res.leibniz[i].value));
    ctx.lineTo(mapX(lfIdx), refY);
    ctx.closePath();
    ctx.fillStyle = withAlpha(palette.curve, palette.isPaper ? 0.08 : 0.13);
    ctx.fill();

    if (!palette.isPaper) {
      ctx.strokeStyle = withAlpha(palette.curve, 0.28); ctx.lineWidth = 7;
      ctx.beginPath();
      for (let i = 0; i <= lfIdx; i++) {
        const px = mapX(i), py = mapY(res.leibniz[i].value);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = palette.curve; ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (let i = 0; i <= lfIdx; i++) {
      const px = mapX(i), py = mapY(res.leibniz[i].value);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const ax = mapX(lfIdx);
    const ay = mapY(res.leibniz[lfIdx].value);
    ctx.strokeStyle = withAlpha(palette.race, 0.78); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax, refY); ctx.stroke();

    if (method === 'race') {
      const cLen = res.inscribed.length;
      const cIdx = Math.min(frameIndex, cLen - 1);
      if (!palette.isPaper) {
        ctx.strokeStyle = withAlpha(palette.primary, 0.28); ctx.lineWidth = 7;
        ctx.beginPath();
        for (let i = 0; i <= cIdx; i++) {
          const px = mapX((i / Math.max(1, cLen - 1)) * (len - 1));
          const py = mapY(res.inscribed[i].value);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = palette.primary; ctx.lineWidth = 2.3;
      ctx.beginPath();
      for (let i = 0; i <= cIdx; i++) {
        const px = mapX((i / Math.max(1, cLen - 1)) * (len - 1));
        const py = mapY(res.inscribed[i].value);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      drawGlowingPoint(ctx, mapX((cIdx / Math.max(1, cLen - 1)) * (len - 1)), mapY(res.inscribed[cIdx].value), palette.primary, 4.6, palette, cIdx === cLen - 1 ? clockSec : undefined);
    }

    drawGlowingPoint(ctx, ax, ay, palette.curve, 4.8, palette, clockSec);
    drawStageBadgeText(ctx, `Leibniz · N=${res.leibniz[lfIdx].n.toLocaleString('en-US')}  S=${formatNum(res.leibniz[lfIdx].value, 8)}`, region.left, region.top - 22, palette.curve);
    ctx.restore();

    if (hover && hover.px >= region.left && hover.px <= region.right) {
      const idx = clamp(Math.round(((hover.px - region.left) / region.width) * (len - 1)), 0, len - 1);
      const item = res.leibniz[idx];
      drawCrosshair(ctx, region, hover, palette, `N=${item.n}  π≈${formatNum(item.value, 8)}  ε=${formatNum(item.absError, 2)}`);
    }
  }
}

export function drawE(rc: RenderContext, res: EBatchResponse): void {
  const { ctx, w, h, palette, frameIndex, hover, clockSec } = rc;
  drawBackground(ctx, w, h, palette);
  const region = getSafePlotRegion(w, h, rc.zen, rc.insetLeft ?? 0, rc.insetRight ?? 0);
  const frames = res.frames;
  const activeIdx = Math.min(frameIndex, frames.length - 1);
  const ymin = 1.85;
  const ymax = 2.82;

  const { mapX, mapY } = drawGridAndAxes(ctx, region, 0.4, frames.length + 0.6, ymin, ymax, palette, 'Taylor 展开阶数 n', '部分和 Sₙ');

  const refY = mapY(res.exactE);
  ctx.save();
  ctx.strokeStyle = palette.ok; ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.moveTo(region.left, refY); ctx.lineTo(region.right, refY); ctx.stroke();
  ctx.setLineDash([]);
  drawStageBadgeText(ctx, `e = ${formatNum(res.exactE, 12)}`, region.right - 6, refY - 17, palette.ok, 'right');

  const barW = Math.min(36, (region.width / Math.max(1, frames.length)) * 0.64);
  for (let i = 0; i <= activeIdx; i++) {
    const f = frames[i];
    const cx = mapX(f.n);
    const prevSum = f.value - f.term;
    const yBase = mapY(ymin);
    const yPrev = mapY(Math.max(ymin, prevSum));
    const yTop = mapY(f.value);
    const isCur = i === activeIdx;

    const grad = ctx.createLinearGradient(0, yPrev, 0, yBase);
    grad.addColorStop(0, withAlpha(palette.curve, isCur ? 0.38 : 0.22));
    grad.addColorStop(1, withAlpha(palette.curve, 0.03));
    ctx.fillStyle = grad;
    ctx.fillRect(cx - barW * 0.5, yPrev, barW, Math.max(1, yBase - yPrev));

    ctx.fillStyle = isCur ? palette.primary : withAlpha(palette.primary, 0.82);
    ctx.fillRect(cx - barW * 0.5, yTop, barW, Math.max(2, yPrev - yTop));

    if (isCur) {
      ctx.strokeStyle = palette.primary; ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - barW * 0.5, yTop, barW, Math.max(1, yBase - yTop));
    }
  }

  ctx.strokeStyle = palette.ink; ctx.lineWidth = 2.1;
  ctx.beginPath();
  for (let i = 0; i <= activeIdx; i++) {
    const px = mapX(frames[i].n), py = mapY(frames[i].value);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();

  const active = frames[activeIdx];
  drawGlowingPoint(ctx, mapX(active.n), mapY(active.value), palette.primary, 5.2, palette, clockSec);
  drawStageBadgeText(ctx, `n=${active.n}  新增 1/${active.n}! = ${formatNum(active.term, 4)}  |Sₙ−e| = ${formatNum(active.absError, 3)}`, region.left, region.top - 22, palette.primary);
  ctx.restore();

  if (hover && hover.px >= region.left && hover.px <= region.right) {
    const est = Math.round(0.4 + ((hover.px - region.left) / region.width) * (frames.length + 0.2));
    const idx = clamp(est - 1, 0, frames.length - 1);
    const f = frames[idx];
    drawCrosshair(ctx, region, hover, palette, `n=${f.n}  S=${formatNum(f.value, 9)}  1/n!=${formatNum(f.term, 3)}`);
  }
}
