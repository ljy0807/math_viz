import { motion } from 'framer-motion';
import { ArrowRight, LogOut, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { LAB_META, SECTORS } from '../data/labs';
import { AtlasUniverse3D } from '../renderers/webgl/AtlasUniverse3D';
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
  { accent: string; glow: string; glyph: string }
> = {
  spectrum: { accent: '#5CE1FF', glow: 'rgba(92, 225, 255, 0.28)', glyph: '✦' },
  analysis: { accent: '#5EF2C4', glow: 'rgba(94, 242, 196, 0.26)', glyph: '∫' },
  algebra: { accent: '#98B4FF', glow: 'rgba(130, 152, 255, 0.28)', glyph: '⊞' },
  number: { accent: '#FFD180', glow: 'rgba(255, 209, 128, 0.28)', glyph: '∞' }
};

/**
 * Act II · Full-Bleed 3D Interactive Planetarium Constellation Atlas
 * Upper sky opens directly onto 4 sculptural 3D mathematical islands linked by photon filaments;
 * Lower translucent liquid-glass sector docks keep ALL 11 labs visible above the fold at 1440×900.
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
  const focusLabId = bayPreview[hoveredSector];
  const focusMeta = LAB_META[focusLabId];
  const focusVis = SECTOR_VISUALS[hoveredSector];

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <div className="cosmic-backdrop" aria-hidden="true" />
      <AtlasUniverse3D theme={theme} activeSector={hoveredSector} activeLab={focusLabId} />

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

      <main className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-1 flex-col justify-between gap-5 px-6 pb-6 pt-2 md:px-10">
        {/* Elevated Open-Sky Stage exposing the 3D Constellation Islands + Focus Telemetry Pill */}
        <div className="flex min-h-[190px] flex-1 flex-col justify-end gap-4 pb-2 lg:flex-row lg:items-end lg:justify-between">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[660px]"
          >
            <h1 className="text-[clamp(2rem,4.1vw,3.45rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-[var(--ink)]">
              今晚，想把哪一条公式
              <br />
              <span className="poetic-accent">点亮成星座？</span>
            </h1>
          </motion.div>

          {/* Holographic Focus Telemetry Pill synced instantaneously on hover */}
          <motion.div
            key={focusLabId}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass flex max-w-[400px] items-center gap-3.5 rounded-2xl px-4 py-3"
          >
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
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-bold text-[var(--ink)]">{focusMeta.title}</div>
              <div className="truncate text-[11.5px] text-[var(--ink-2)]">{focusMeta.summary}</div>
              <div className="mt-0.5 overflow-hidden text-[11px]" style={{ color: focusVis.accent }}>
                <MathTex tex={focusMeta.formulaTex} />
              </div>
            </div>
          </motion.div>
        </div>

        {/* Lower 2×2 Translucent Liquid-Glass Constellation Docks — ALL 11 labs above the fold! */}
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {SECTORS.map((sector, sIdx) => {
            const vis = SECTOR_VISUALS[sector.id];
            const activeLab = bayPreview[sector.id];
            const isFocused = hoveredSector === sector.id;
            return (
              <motion.section
                key={sector.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: sIdx * 0.05, ease: [0.16, 1, 0.3, 1] }}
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
                className="sector-bay flex flex-col justify-between gap-3 rounded-2xl p-4"
              >
                <div className="relative z-10 grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_168px] sm:items-center">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border text-[16px]"
                        style={{
                          borderColor: `${vis.accent}66`,
                          backgroundColor: `${vis.accent}18`,
                          color: vis.accent,
                          boxShadow: isFocused ? `0 0 22px ${vis.glow}` : undefined
                        }}
                      >
                        {vis.glyph}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-[17px] font-bold leading-tight text-[var(--ink)]">
                          {sector.title}
                        </h2>
                        <span className="text-[11px] text-[var(--ink-muted)]">{sector.subtitle}</span>
                      </div>
                    </div>

                    {/* All clickable lab launch portals in this sector */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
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
                              setBayPreview((p) => ({ ...p, [sector.id]: labId }));
                            }}
                            onFocus={() => {
                              setHoveredSector(sector.id);
                              setBayPreview((p) => ({ ...p, [sector.id]: labId }));
                            }}
                            onClick={() => onSelectLab(labId)}
                            className="group inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold text-[var(--ink)] hover:-translate-y-0.5 transition-[transform,border-color,background-color]"
                            style={{
                              borderColor: selected ? `${vis.accent}99` : 'var(--border-strong)',
                              backgroundColor: selected ? `${vis.accent}22` : 'var(--surface-input)'
                            }}
                          >
                            <span className="mono-num text-[13px] font-bold" style={{ color: vis.accent }}>
                              {m.symbol}
                            </span>
                            <span>{m.shortTitle}</span>
                            <ArrowRight className="h-3 w-3 opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-transform" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Compact Live Generative Preview Portal */}
                  <div className="hidden overflow-hidden rounded-xl border border-[var(--border-strong)] sm:block">
                    <LabThumbnail labId={activeLab} theme={theme} hovered={isFocused} />
                  </div>
                </div>
              </motion.section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
