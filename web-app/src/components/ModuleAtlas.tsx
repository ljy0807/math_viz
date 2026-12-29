import { motion } from 'framer-motion';
import { ArrowRight, LogOut, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LAB_META, SECTORS } from '../data/labs';
import type { LabId, SectorId, ThemeMode } from '../types/math';
import { LabThumbnail } from './LabThumbnail';
import { MathTex } from './MathTex';

interface ModuleAtlasProps {
  username: string;
  sourceHash: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectLab: (id: LabId) => void;
  onLogout: () => void;
}

const SECTOR_VISUALS: Record<
  SectorId,
  { accent: string; glow: string; glyph: string; desc: string }
> = {
  spectrum: {
    accent: '#5CE1FF',
    glow: 'rgba(92, 225, 255, 0.24)',
    glyph: '✦',
    desc: '追踪 π 与 e 的逼近轨迹。每一次加项、每一圈割圆多边形，都由纯 C++17 核心即时重算。'
  },
  analysis: {
    accent: '#5EF2C4',
    glow: 'rgba(94, 242, 196, 0.22)',
    glyph: '∫',
    desc: '将中点矩形、Simpson 抛物拱、动态割线与黄金分割光柱放进同一座光学分析剧场。'
  },
  algebra: {
    accent: '#98B4FF',
    glow: 'rgba(130, 152, 255, 0.24)',
    glyph: '⊞',
    desc: '三维菲涅尔方程平面、复平面共轭根向量与实时晶格变形，所有变换直连原生线性代数内核。'
  },
  number: {
    accent: '#FFD180',
    glow: 'rgba(255, 209, 128, 0.24)',
    glyph: '∞',
    desc: '穿过光学进制棱镜，跨越浮点精度边界，在三维数字星环中凝视无损大整数。'
  }
};

function AtlasStarfield({ accent }: { accent: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const accentRef = useRef(accent);
  accentRef.current = accent;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stars = Array.from({ length: 120 }, (_, i) => ({
      x: ((i * 73.13) % 100) / 100,
      y: ((i * 41.79) % 100) / 100,
      r: (i % 7 === 0 ? 1.8 : 0.9) + (i % 3) * 0.2,
      sp: 0.3 + (i % 5) * 0.14
    }));

    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const isPaper = document.documentElement.getAttribute('data-theme') === 'paper';
      const t = reduced ? 0 : (now - t0) * 0.001;

      stars.forEach((s, i) => {
        const px = s.x * w;
        const py = s.y * h;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * s.sp + i));
        ctx.fillStyle = isPaper ? `rgba(29,78,216,${tw * 0.12})` : i % 9 === 0 ? accentRef.current : `rgba(218,236,255,${tw * 0.55})`;
        ctx.globalAlpha = isPaper ? 1 : tw * 0.8;
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0 h-full w-full" aria-hidden="true" />;
}

/**
 * Act II · 1-Screen Deep-Space Constellation Atlas
 * ALL 4 sectors and ALL 11 labs fit cleanly inside a single 1440×900 viewport!
 * Hovering any lab inside a sector instantaneously morphs that bay's live animated preview!
 */
export function ModuleAtlas({
  username,
  sourceHash,
  theme,
  onToggleTheme,
  onSelectLab,
  onLogout
}: ModuleAtlasProps) {
  const [bayPreview, setBayPreview] = useState<Record<SectorId, LabId>>({
    spectrum: 'pi',
    analysis: 'integral',
    algebra: 'matrix',
    number: 'high'
  });
  const [hoveredSector, setHoveredSector] = useState<SectorId>('spectrum');

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <div className="cosmic-backdrop" aria-hidden="true" />
      <div className="cosmic-aurora cosmic-aurora-a" aria-hidden="true" />
      <div className="cosmic-aurora cosmic-aurora-b" aria-hidden="true" />
      <AtlasStarfield accent={SECTOR_VISUALS[hoveredSector].accent} />

      <header className="relative z-20 flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface-glass)] px-6 backdrop-blur-md md:px-10">
        <div className="flex items-center gap-3">
          <span className="brand-sigil" aria-hidden="true">
            <span className="brand-sigil-core" />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-[16px] font-extrabold tracking-tight text-[var(--ink)]">math_viz</span>
            <span className="mono-num text-[10.5px] text-[var(--ink-muted)]">
              SOURCE · {sourceHash.slice(0, 10)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="mono-num hidden items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-input)] px-3 py-1 text-[12px] text-[var(--ink)] sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-[var(--signal-primary)] shadow-[0_0_8px_var(--signal-primary)]" />
            <span>{username}</span>
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="切换主题"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--signal-primary)] hover:text-[var(--ink)] transition-colors"
          >
            {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{theme === 'obsidian' ? '浅色手稿' : '深空蓝曜'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>退出观测</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col justify-center gap-7 px-6 py-6 md:px-10">
        {/* Poetic masthead row */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <h1 className="text-[clamp(2.1rem,4.4vw,3.5rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[var(--ink)]">
            今晚，想把哪一条公式
            <br />
            <span className="poetic-accent">点亮成星座？</span>
          </h1>
          <p className="max-w-[40ch] text-[13.5px] leading-relaxed text-[var(--ink-2)] lg:text-right">
            四片星域，十一座观测舱。悬停任意模块即时预览动态光影，点击直入实时联动工作台。
          </p>
        </div>

        {/* 2×2 Radiant Aurora Sector Bays — ALL 11 labs immediately visible above the fold! */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {SECTORS.map((sector, sIdx) => {
            const vis = SECTOR_VISUALS[sector.id];
            const activeLab = bayPreview[sector.id];
            const activeMeta = LAB_META[activeLab];
            return (
              <motion.section
                key={sector.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: sIdx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                onPointerEnter={() => setHoveredSector(sector.id)}
                onPointerMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
                  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
                }}
                style={
                  {
                    '--bay-accent': vis.accent,
                    '--bay-glow': vis.glow
                  } as React.CSSProperties
                }
                className="sector-bay flex flex-col justify-between gap-4 rounded-2xl p-5"
              >
                <div className="relative z-10 grid grid-cols-1 gap-4 sm:grid-cols-[1fr_190px] sm:items-center">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border text-[18px]"
                        style={{
                          borderColor: `${vis.accent}66`,
                          backgroundColor: `${vis.accent}18`,
                          color: vis.accent,
                          boxShadow: `0 0 22px ${vis.glow}`
                        }}
                      >
                        {vis.glyph}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[20px] font-bold leading-tight text-[var(--ink)]">
                          {sector.title}
                        </h2>
                        <span className="text-[11.5px] text-[var(--ink-muted)]">{sector.subtitle}</span>
                      </div>
                    </div>
                    <p className="text-[12.5px] leading-relaxed text-[var(--ink-2)]">{vis.desc}</p>
                    <div className="overflow-hidden pt-0.5 text-[11px] text-[var(--ink-2)]">
                      <MathTex tex={activeMeta.formulaTex} />
                    </div>
                  </div>

                  {/* Dynamic Live Preview Portal */}
                  <div className="hidden overflow-hidden rounded-xl border border-[var(--border-strong)] sm:block">
                    <LabThumbnail labId={activeLab} theme={theme} hovered={hoveredSector === sector.id} />
                  </div>
                </div>

                {/* All clickable lab portal buttons in this sector */}
                <div className="relative z-10 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3.5">
                  {sector.ids.map((labId) => {
                    const m = LAB_META[labId];
                    const selected = activeLab === labId;
                    return (
                      <button
                        key={labId}
                        type="button"
                        data-lab={labId}
                        onPointerEnter={() => setBayPreview((p) => ({ ...p, [sector.id]: labId }))}
                        onFocus={() => setBayPreview((p) => ({ ...p, [sector.id]: labId }))}
                        onClick={() => onSelectLab(labId)}
                        className="group inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[12.5px] font-semibold text-[var(--ink)] hover:-translate-y-0.5 transition-[transform,border-color,background-color]"
                        style={{
                          borderColor: selected ? `${vis.accent}99` : 'var(--border-strong)',
                          backgroundColor: selected ? `${vis.accent}1f` : 'var(--surface-input)'
                        }}
                      >
                        <span className="mono-num text-[14px] font-bold" style={{ color: vis.accent }}>
                          {m.symbol}
                        </span>
                        <span>{m.shortTitle}</span>
                        <ArrowRight className="h-3.5 w-3.5 opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-transform" />
                      </button>
                    );
                  })}
                </div>
              </motion.section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
