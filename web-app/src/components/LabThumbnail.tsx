import { useEffect, useRef } from 'react';
import type { LabId, ThemeMode } from '../types/math';
import { readPalette, withAlpha } from '../utils/format';

interface LabThumbnailProps {
  labId: LabId;
  theme: ThemeMode;
  hovered: boolean;
}

const TAU = Math.PI * 2;

/**
 * Bespoke High-DPI generative visual portal for each of the 11 mathematical labs.
 * Static/serene at rest and gently alive on hover (honoring prefers-reduced-motion).
 */
export function LabThumbnail({ labId, theme, hovered }: LabThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverRef = useRef(hovered);
  hoverRef.current = hovered;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let phase = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) * 0.001);
      last = now;
      if (!reduced) {
        phase += dt * (hoverRef.current ? 1.55 : 0.42);
      }

      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 124;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pal = readPalette();

      // Atmospheric background gradient
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 6, w * 0.5, h * 0.5, w * 0.72);
      bg.addColorStop(0, pal.isPaper ? '#F8F6F0' : '#0E1525');
      bg.addColorStop(1, pal.isPaper ? '#EFECE2' : '#070A11');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural grid
      ctx.strokeStyle = withAlpha(pal.ink, pal.isPaper ? 0.04 : 0.04);
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 24) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 24; y < h; y += 24) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      ctx.save();
      if (!pal.isPaper) ctx.shadowBlur = 10;

      if (labId === 'pi') {
        const cx = w * 0.3;
        const cy = h * 0.5;
        const r = h * 0.37;
        ctx.strokeStyle = withAlpha(pal.curve, 0.8);
        ctx.shadowColor = pal.curve;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();

        const sides = 6 + Math.floor(((Math.sin(phase * 0.7) + 1) * 0.5) * 6);
        ctx.beginPath();
        for (let i = 0; i <= sides; i++) {
          const a = -Math.PI / 2 + (i * TAU) / sides + phase * 0.12;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.fillStyle = withAlpha(pal.primary, 0.16);
        ctx.fill();
        ctx.strokeStyle = pal.primary;
        ctx.shadowColor = pal.primary;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Leibniz oscillating wave
        ctx.strokeStyle = pal.curve;
        ctx.shadowColor = pal.curve;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i <= 32; i++) {
          const u = i / 32;
          const x = w * 0.52 + u * w * 0.42;
          const env = Math.exp(-u * 3.1);
          const y = h * 0.5 + Math.sin(u * 18 + phase) * h * 0.28 * env;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = pal.ok;
        ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.moveTo(w * 0.52, h * 0.5); ctx.lineTo(w * 0.94, h * 0.5); ctx.stroke();
      } else if (labId === 'e') {
        const yBase = h * 0.84;
        const n = 9;
        let sum = 0;
        let fact = 1;
        for (let i = 0; i < n; i++) {
          if (i > 0) fact *= i;
          sum += 1 / fact;
          const bw = (w * 0.78) / n - 5;
          const bx = w * 0.11 + i * ((w * 0.78) / n);
          const bh = (sum / 2.95) * (h * 0.66) * (0.94 + 0.06 * Math.sin(phase - i * 0.35));
          const g = ctx.createLinearGradient(0, yBase - bh, 0, yBase);
          g.addColorStop(0, withAlpha(pal.primary, 0.95));
          g.addColorStop(1, withAlpha(pal.primary, 0.12));
          ctx.fillStyle = g;
          ctx.shadowBlur = i === n - 1 ? 10 : 0;
          ctx.shadowColor = pal.primary;
          ctx.fillRect(bx, yBase - bh, bw, bh);
        }
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = pal.ok;
        ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.22); ctx.lineTo(w * 0.92, h * 0.22); ctx.stroke();
      } else if (labId === 'integral') {
        const yBase = h * 0.8;
        const bars = 8;
        for (let i = 0; i < bars; i++) {
          const u = (i + 0.5) / bars;
          const v = Math.sin(u * Math.PI);
          const bx = w * 0.1 + (i / bars) * w * 0.8;
          const bw = (w * 0.8) / bars - 3;
          const bh = v * h * 0.58;
          const g = ctx.createLinearGradient(0, yBase - bh, 0, yBase);
          g.addColorStop(0, withAlpha(pal.primary, 0.52));
          g.addColorStop(1, withAlpha(pal.primary, 0.06));
          ctx.fillStyle = g;
          ctx.fillRect(bx, yBase - bh, bw, bh);
          ctx.strokeStyle = withAlpha(pal.primary, 0.72);
          ctx.lineWidth = 1;
          ctx.strokeRect(bx, yBase - bh, bw, bh);
        }
        ctx.strokeStyle = pal.ok;
        ctx.shadowColor = pal.ok;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const u = i / 48;
          const x = w * 0.1 + u * w * 0.8;
          const y = yBase - Math.sin(u * Math.PI) * h * 0.58;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        // Moving sweep ray
        const sx = w * 0.1 + ((phase * 0.22) % 1) * w * 0.8;
        ctx.strokeStyle = withAlpha(pal.curve, 0.65);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(sx, h * 0.14); ctx.lineTo(sx, yBase); ctx.stroke();
      } else if (labId === 'derivative') {
        const f = (x: number) => Math.sin(x * 1.4) * 0.62;
        const px = (x: number) => w * 0.5 + x * w * 0.22;
        const py = (y: number) => h * 0.52 - y * h * 0.44;
        ctx.strokeStyle = pal.ink;
        ctx.shadowColor = pal.curve;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const x = -2.1 + (i / 48) * 4.2;
          if (i === 0) ctx.moveTo(px(x), py(f(x))); else ctx.lineTo(px(x), py(f(x)));
        }
        ctx.stroke();
        const x0 = 0.25;
        const hh = 0.12 + ((Math.cos(phase * 0.9) + 1) * 0.5) * 0.95;
        const sl = (f(x0 + hh) - f(x0 - hh)) / (2 * hh);
        ctx.strokeStyle = pal.primary;
        ctx.shadowColor = pal.primary;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px(x0 - 1.5), py(f(x0) - sl * 1.5));
        ctx.lineTo(px(x0 + 1.5), py(f(x0) + sl * 1.5));
        ctx.stroke();
        ctx.fillStyle = pal.curve;
        ctx.beginPath(); ctx.arc(px(x0 - hh), py(f(x0 - hh)), 3.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(px(x0 + hh), py(f(x0 + hh)), 3.2, 0, TAU); ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.beginPath(); ctx.arc(px(x0), py(f(x0)), 4, 0, TAU); ctx.fill();
      } else if (labId === 'root') {
        const bw = (0.14 + 0.34 * ((Math.cos(phase * 0.65) + 1) * 0.5)) * w;
        ctx.fillStyle = withAlpha(pal.curve, 0.16);
        ctx.fillRect(w * 0.52 - bw * 0.5, h * 0.12, bw, h * 0.76);
        ctx.strokeStyle = pal.curve;
        ctx.shadowColor = pal.curve;
        ctx.beginPath();
        ctx.moveTo(w * 0.52 - bw * 0.5, h * 0.12); ctx.lineTo(w * 0.52 - bw * 0.5, h * 0.88);
        ctx.moveTo(w * 0.52 + bw * 0.5, h * 0.12); ctx.lineTo(w * 0.52 + bw * 0.5, h * 0.88);
        ctx.stroke();
        ctx.strokeStyle = pal.ink;
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const u = i / 40;
          const x = w * 0.08 + u * w * 0.84;
          const t = (u - 0.52) * 3.8;
          const y = h * 0.52 - (t * t * t * 0.25 - t * 0.75) * h * 0.32;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = pal.ok;
        ctx.shadowColor = pal.ok;
        ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(w * 0.52, h * 0.52, 7 + Math.sin(phase * 2.5) * 1.5, 0, TAU); ctx.stroke();
        ctx.fillStyle = pal.ok;
        ctx.beginPath(); ctx.arc(w * 0.52, h * 0.52, 3, 0, TAU); ctx.fill();
      } else if (labId === 'extremum') {
        ctx.fillStyle = withAlpha(pal.primary, 0.14);
        const span = 0.24 + 0.18 * ((Math.cos(phase * 0.65) + 1) * 0.5);
        ctx.fillRect(w * (0.5 - span * 0.5), h * 0.12, w * span, h * 0.76);
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i <= 44; i++) {
          const u = i / 44;
          const x = w * 0.1 + u * w * 0.8;
          const t = (u - 0.5) * 2.2;
          const y = h * 0.76 - t * t * h * 0.52;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = pal.primary;
        ctx.shadowColor = pal.primary;
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.76, 4.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = pal.ok;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.76, 9, 0, TAU); ctx.stroke();
      } else if (labId === 'linear') {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const rot = phase * 0.35;
        const drawPlane = (ang: number, color: string) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.fillStyle = withAlpha(color, 0.2);
          ctx.strokeStyle = withAlpha(color, 0.9);
          ctx.shadowColor = color;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(-42, -26); ctx.lineTo(36, -18); ctx.lineTo(46, 28); ctx.lineTo(-30, 18);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.restore();
        };
        drawPlane(rot * 0.4 + 0.18, pal.curve);
        drawPlane(-rot * 0.3 - 0.42, pal.primary);
        drawPlane(rot * 0.2 + 1.05, pal.race);
        ctx.fillStyle = pal.ok;
        ctx.shadowColor = pal.ok;
        ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, TAU); ctx.fill();
      } else if (labId === 'quadratic') {
        // Left parabola + right complex conjugate plane
        ctx.strokeStyle = pal.curve;
        ctx.shadowColor = pal.curve;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const u = i / 36;
          const x = w * 0.08 + u * w * 0.36;
          const t = (u - 0.5) * 2.2;
          const y = h * 0.62 - Math.sin(phase) * 14 - t * t * h * 0.42;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = withAlpha(pal.ink, 0.2);
        ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.moveTo(w * 0.52, h * 0.5); ctx.lineTo(w * 0.9, h * 0.5);
        ctx.moveTo(w * 0.71, h * 0.16); ctx.lineTo(w * 0.71, h * 0.84); ctx.stroke();
        const dy = Math.abs(Math.sin(phase * 0.8)) * 28 + 10;
        ctx.strokeStyle = pal.primary; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(w * 0.71, h * 0.5); ctx.lineTo(w * 0.78, h * 0.5 - dy); ctx.stroke();
        ctx.strokeStyle = pal.ok;
        ctx.beginPath(); ctx.moveTo(w * 0.71, h * 0.5); ctx.lineTo(w * 0.78, h * 0.5 + dy); ctx.stroke();
        ctx.fillStyle = pal.primary; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.5 - dy, 3.2, 0, TAU); ctx.fill();
        ctx.fillStyle = pal.ok; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.5 + dy, 3.2, 0, TAU); ctx.fill();
      } else if (labId === 'matrix') {
        const cx = w * 0.5;
        const cy = h * 0.52;
        const sh = Math.sin(phase * 0.8) * 0.45 + 0.5;
        const tx = (x: number, y: number) => cx + (x + y * sh) * 24;
        const ty = (x: number, y: number) => cy - (y + x * 0.15) * 22;
        ctx.strokeStyle = withAlpha(pal.curve, 0.4);
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1;
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath(); ctx.moveTo(tx(k, -2), ty(k, -2)); ctx.lineTo(tx(k, 2), ty(k, 2)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(tx(-2, k), ty(-2, k)); ctx.lineTo(tx(2, k), ty(2, k)); ctx.stroke();
        }
        ctx.fillStyle = withAlpha(pal.primary, 0.22);
        ctx.strokeStyle = pal.primary;
        ctx.shadowColor = pal.primary;
        ctx.shadowBlur = 8;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx(0, 0), ty(0, 0)); ctx.lineTo(tx(1, 0), ty(1, 0));
        ctx.lineTo(tx(1, 1), ty(1, 1)); ctx.lineTo(tx(0, 1), ty(0, 1));
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (labId === 'base') {
        // Radix nodes with glowing Bezier conduits
        const lx = w * 0.2;
        const mx = w * 0.5;
        const rx = w * 0.8;
        for (let i = 0; i < 4; i++) {
          const y = h * (0.24 + i * 0.18);
          ctx.strokeStyle = withAlpha(pal.primary, 0.45);
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(lx, y); ctx.bezierCurveTo(lx + 40, y, mx - 28, h * 0.5, mx, h * 0.5); ctx.stroke();
          ctx.strokeStyle = withAlpha(pal.curve, 0.45);
          ctx.beginPath(); ctx.moveTo(mx, h * 0.5); ctx.bezierCurveTo(mx + 28, h * 0.5, rx - 40, y, rx, y); ctx.stroke();
          ctx.fillStyle = pal.primary; ctx.beginPath(); ctx.arc(lx, y, 4, 0, TAU); ctx.fill();
          ctx.fillStyle = pal.curve; ctx.beginPath(); ctx.arc(rx, y, 4, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = pal.ok;
        ctx.shadowColor = pal.ok;
        ctx.beginPath(); ctx.arc(mx, h * 0.5, 7 + Math.sin(phase * 2) * 1.2, 0, TAU); ctx.fill();
      } else {
        // high precision dual stacks feeding operator core
        const drawStack = (x: number, count: number, color: string) => {
          for (let i = 0; i < count; i++) {
            const y = h * 0.78 - i * 16;
            ctx.fillStyle = withAlpha(color, 0.22 + i * 0.12);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.roundRect(x - 24, y - 10, 48, 12, 3); ctx.fill(); ctx.stroke();
          }
        };
        drawStack(w * 0.25, 4, pal.curve);
        drawStack(w * 0.75, 3, pal.primary);
        ctx.fillStyle = pal.primary;
        ctx.shadowColor = pal.primary;
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.52, 13, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = pal.isPaper ? '#fff' : '#0b0e14';
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('×', w * 0.5, h * 0.52);
      }
      ctx.restore();

      if (!reduced && (hoverRef.current || phase < 0.05)) {
        raf = requestAnimationFrame(draw);
      } else if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [labId, theme]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-[118px] w-full border-b border-[var(--border)]"
      aria-hidden="true"
    />
  );
}
