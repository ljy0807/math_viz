import { motion } from 'framer-motion';
import { ArrowUpRight, LogOut, Moon, Sun } from 'lucide-react';
import { LAB_META, SECTORS } from '../data/labs';
import type { LabId, ThemeMode } from '../types/math';
import { MathTex } from './MathTex';

interface ModuleAtlasProps {
  username: string;
  sourceHash: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectLab: (id: LabId) => void;
  onLogout: () => void;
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
          <span className="text-[15px] font-bold tracking-tight text-[var(--ink)]">math_viz</span>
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

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-10 md:px-10">
        <div className="mb-8 flex flex-col gap-1.5">
          <h1 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold tracking-[-0.035em] text-[var(--ink)]">
            选择计算实验
          </h1>
          <p className="max-w-[54ch] text-[13.5px] text-[var(--ink-2)]">
            十一座交互实验全部由纯 C++17 编译的 WebAssembly 内核驱动，点击任意模块直接进入可视化工作台。
          </p>
        </div>

        <div className="flex flex-col gap-7">
          {SECTORS.map((sector) => {
            const colsClass =
              sector.ids.length === 4
                ? 'md:grid-cols-2 lg:grid-cols-4'
                : sector.ids.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 lg:grid-cols-3';
            return (
              <section key={sector.id} className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-2">
                  <h2 className="text-[15px] font-bold text-[var(--ink)]">{sector.title}</h2>
                  <span className="text-[12px] text-[var(--ink-muted)]">{sector.subtitle}</span>
                </div>
                <div className={`grid grid-cols-1 gap-3 ${colsClass}`}>
                  {sector.ids.map((labId, idx) => {
                    const meta = LAB_META[labId];
                    return (
                      <motion.button
                        key={labId}
                        type="button"
                        data-lab={labId}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                        onClick={() => onSelectLab(labId)}
                        className="group flex flex-col items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--signal-primary)]/60 hover:-translate-y-0.5 transition-[transform,border-color] duration-200"
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="mono-num text-[20px] font-semibold text-[var(--signal-primary)]">
                            {meta.symbol}
                          </span>
                          <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)] group-hover:text-[var(--signal-primary)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                        </div>
                        <div>
                          <h3 className="text-[14px] font-bold text-[var(--ink)]">{meta.title}</h3>
                          <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-2)]">
                            {meta.summary}
                          </p>
                        </div>
                        <div className="mt-auto w-full overflow-hidden border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--ink-2)]">
                          <MathTex tex={meta.formulaTex} />
                        </div>
                        <span className="mono-num text-[10.5px] text-[var(--ink-muted)]">
                          {meta.sourceFile}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
