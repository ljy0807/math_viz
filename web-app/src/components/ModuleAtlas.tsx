import { motion } from 'framer-motion';
import { ArrowRight, LogOut, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { LAB_META, SECTORS } from '../data/labs';
import { AtlasUniverse3D } from '../renderers/webgl/AtlasUniverse3D';
import type { LabId, SectorId, ThemeMode } from '../types/math';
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
  { accent: string; glow: string; glyph: string }
> = {
  spectrum: { accent: '#5CE1FF', glow: 'rgba(92, 225, 255, 0.28)', glyph: '✦' },
  analysis: { accent: '#5EF2C4', glow: 'rgba(94, 242, 196, 0.26)', glyph: '∫' },
  algebra: { accent: '#98B4FF', glow: 'rgba(130, 152, 255, 0.28)', glyph: '⊞' },
  number: { accent: '#FFD180', glow: 'rgba(255, 209, 128, 0.28)', glyph: '∞' }
};

/**
 * Act II · Monumental 11-Sculpture 3D Mirror Gallery
 * Upper 70% opens completely onto the colossal rotating 3D sculpture & its real-time Obsidian mirror reflection;
 * Bottom architectural 4-column glass dock keeps ALL 11 labs directly clickable in one 1440×900 viewport!
 */
export function ModuleAtlas({
  username,
  sourceHash,
  theme,
  onToggleTheme,
  onSelectLab,
  onLogout
}: ModuleAtlasProps) {
  const [hoveredSector, setHoveredSector] = useState<SectorId>('algebra');
  const [activeLab, setActiveLab] = useState<LabId>('quadratic');
  const focusMeta = LAB_META[activeLab];
  const focusVis = SECTOR_VISUALS[hoveredSector];

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <div className="cosmic-backdrop" aria-hidden="true" />
      <AtlasUniverse3D theme={theme} activeSector={hoveredSector} activeLab={activeLab} />

      {/* Floating Borderless Top Glass Command Header */}
      <header className="relative z-20 flex h-16 shrink-0 items-center justify-between px-6 md:px-10">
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
        <div className="flex items-center gap-2">
          <span className="liquid-glass mono-num hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] text-[var(--ink)] sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-[var(--signal-primary)] shadow-[0_0_8px_var(--signal-primary)]" />
            <span>{username}</span>
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="切换主题"
            className="liquid-glass inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--signal-primary)] hover:text-[var(--ink)] transition-colors"
          >
            {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{theme === 'obsidian' ? '浅色手稿' : '深空蓝曜'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="liquid-glass inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>退出观测</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-between gap-6 px-6 pb-6 pt-2 md:px-10">
        {/* Upper 70% Open Museum Gallery: Left poetic masthead + live formula spotlight, Right unobstructed 3D sculpture */}
        <div className="flex flex-1 flex-col justify-center gap-6 py-2">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[540px]"
          >
            <h1 className="text-[clamp(2.2rem,4.4vw,3.8rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-[var(--ink)]">
              今晚，想把哪一条公式
              <br />
              <span className="poetic-accent">点亮成星座？</span>
            </h1>

            <motion.div
              key={activeLab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="liquid-glass mt-6 flex flex-col gap-2.5 rounded-2xl p-4"
            >
              <div className="flex items-center gap-3">
                <span
                  className="mono-num grid h-11 w-11 shrink-0 place-items-center rounded-xl border text-[20px] font-bold"
                  style={{
                    borderColor: `${focusVis.accent}88`,
                    backgroundColor: `${focusVis.accent}20`,
                    color: focusVis.accent,
                    boxShadow: `0 0 24px ${focusVis.glow}`
                  }}
                >
                  {focusMeta.symbol}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[16px] font-bold text-[var(--ink)]">{focusMeta.title}</div>
                  <div className="truncate text-[12px] text-[var(--ink-2)]">{focusMeta.summary}</div>
                </div>
              </div>
              <div className="overflow-x-auto border-t border-[var(--border)] pt-2.5 text-[13.5px]" style={{ color: focusVis.accent }}>
                <MathTex tex={focusMeta.formulaTex} />
              </div>
              <button
                type="button"
                onClick={() => onSelectLab(activeLab)}
                className="mt-1 inline-flex h-9 w-fit items-center gap-2 rounded-xl px-4 text-[12.5px] font-bold transition-transform hover:-translate-y-0.5"
                style={{
                  backgroundColor: focusVis.accent,
                  color: theme === 'paper' ? '#FFFFFF' : '#050B16',
                  boxShadow: `0 10px 26px ${focusVis.glow}`
                }}
              >
                <span>进入「{focusMeta.shortTitle}」实时观测舱</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          </motion.div>
        </div>

        {/* Lower Sleek 4-Column Architectural Launch Dock — ALL 11 labs directly clickable above the fold! */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {SECTORS.map((sector, sIdx) => {
            const vis = SECTOR_VISUALS[sector.id];
            const isFocused = hoveredSector === sector.id;
            return (
              <motion.section
                key={sector.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: sIdx * 0.05, ease: [0.16, 1, 0.3, 1] }}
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
                className="sector-bay flex flex-col gap-2.5 rounded-2xl p-3.5"
              >
                <div className="relative z-10 flex items-center gap-2.5">
                  <span
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-[15px]"
                    style={{
                      borderColor: `${vis.accent}66`,
                      backgroundColor: `${vis.accent}18`,
                      color: vis.accent,
                      boxShadow: isFocused ? `0 0 18px ${vis.glow}` : undefined
                    }}
                  >
                    {vis.glyph}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-[14.5px] font-bold leading-tight text-[var(--ink)]">{sector.title}</h2>
                    <span className="truncate text-[10.5px] text-[var(--ink-muted)]">{sector.subtitle}</span>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-2.5">
                  {sector.ids.map((labId) => {
                    const m = LAB_META[labId];
                    const selected = activeLab === labId;
                    return (
                      <button
                        key={labId}
                        type="button"
                        data-lab={labId}
                        onPointerEnter={() => {
                          setHoveredSector(sector.id);
                          setActiveLab(labId);
                        }}
                        onFocus={() => {
                          setHoveredSector(sector.id);
                          setActiveLab(labId);
                        }}
                        onClick={() => onSelectLab(labId)}
                        className="group inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-semibold text-[var(--ink)] hover:-translate-y-0.5 transition-[transform,border-color,background-color]"
                        style={{
                          borderColor: selected ? vis.accent : 'var(--border-strong)',
                          backgroundColor: selected ? `${vis.accent}26` : 'var(--surface-input)'
                        }}
                      >
                        <span className="mono-num text-[12.5px] font-bold" style={{ color: vis.accent }}>
                          {m.symbol}
                        </span>
                        <span>{m.shortTitle}</span>
                        <ArrowRight className="h-3 w-3 opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-transform" />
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
