import { motion } from 'framer-motion';
import { ArrowUpRight, LogOut, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { LAB_META, SECTORS } from '../data/labs';
import type { LabId, ThemeMode } from '../types/math';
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

function LabCard({
  labId,
  theme,
  index,
  onSelect
}: {
  labId: LabId;
  theme: ThemeMode;
  index: number;
  onSelect: (id: LabId) => void;
}) {
  const meta = LAB_META[labId];
  const [hovered, setHovered] = useState(false);

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <motion.button
      type="button"
      data-lab={labId}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.03, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={handleMove}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onClick={() => onSelect(labId)}
      className="spotlight-card group flex flex-col items-stretch rounded-2xl text-left"
    >
      <LabThumbnail labId={labId} theme={theme} hovered={hovered} />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="mono-num text-[16px] font-bold text-[var(--signal-primary)]">
              {meta.symbol}
            </span>
            <h3 className="text-[14.5px] font-bold text-[var(--ink)]">{meta.title}</h3>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)] group-hover:text-[var(--signal-primary)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
        </div>
        <p className="text-[12.5px] leading-relaxed text-[var(--ink-2)]">{meta.summary}</p>
        <div className="mt-auto w-full overflow-hidden border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--ink-2)]">
          <MathTex tex={meta.formulaTex} />
        </div>
        <span className="mono-num text-[10.5px] text-[var(--ink-muted)]">{meta.sourceFile}</span>
      </div>
    </motion.button>
  );
}

export function ModuleAtlas({
  username,
  sourceHash,
  theme,
  onToggleTheme,
  onSelectLab,
  onLogout
}: ModuleAtlasProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)]">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface-glass)] px-6 backdrop-blur-md md:px-10">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-[13px] font-bold text-[var(--signal-primary)]">
            ∫
          </span>
          <span className="text-[15.5px] font-bold tracking-tight text-[var(--ink)]">math_viz</span>
          <span className="mono-num hidden text-[11px] text-[var(--ink-muted)] sm:inline">
            {sourceHash.slice(0, 10)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="mono-num mr-1 hidden text-[12px] text-[var(--ink-2)] sm:inline">
            {username}
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="切换主题"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{theme === 'obsidian' ? '浅色手稿' : '暗曜石'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>退出</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1340px] flex-1 px-6 py-10 md:px-10">
        <div className="mb-9 flex flex-col gap-1.5">
          <h1 className="text-[clamp(1.9rem,3.8vw,2.8rem)] font-extrabold tracking-[-0.04em] text-[var(--ink)]">
            选择计算实验
          </h1>
          <p className="max-w-[54ch] text-[14px] text-[var(--ink-2)]">
            十一座交互实验均配备实时动态预览，进入后任意输入参数或拖拽画布控制柄，画面与 C++17 核心即时联动。
          </p>
        </div>

        <div className="flex flex-col gap-9">
          {SECTORS.map((sector) => {
            const colsClass =
              sector.ids.length === 4
                ? 'md:grid-cols-2 xl:grid-cols-4'
                : sector.ids.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 lg:grid-cols-3';
            return (
              <section key={sector.id} className="flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-2">
                  <h2 className="text-[16px] font-bold text-[var(--ink)]">{sector.title}</h2>
                  <span className="text-[12.5px] text-[var(--ink-muted)]">{sector.subtitle}</span>
                </div>
                <div className={`grid grid-cols-1 gap-4 ${colsClass}`}>
                  {sector.ids.map((labId, idx) => (
                    <LabCard
                      key={labId}
                      labId={labId}
                      theme={theme}
                      index={idx}
                      onSelect={onSelectLab}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
