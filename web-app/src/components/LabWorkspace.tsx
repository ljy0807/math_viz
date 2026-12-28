import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  Copy,
  Cpu,
  Download,
  Maximize2,
  Minimize2,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LAB_META, LAB_ORDER } from '../data/labs';
import { buildLabModel } from '../engine/modelBuilder';
import { drawLabStage } from '../renderers/canvas2d';
import type { HoverPoint, ViewTransform } from '../renderers/canvas2d/primitives';
import { ThreeStage } from '../renderers/webgl/ThreeStage';
import type {
  LabId,
  LabParams,
  LinearBatchResponse,
  MatrixBatchResponse,
  ThemeMode,
  WasmTelemetry
} from '../types/math';
import { copyText, exportCanvasPng, exportCsv, exportJson } from '../utils/export';
import { clamp, formatBytes, readPalette } from '../utils/format';
import { ConvergenceChart } from './ConvergenceChart';
import { LabControls } from './LabControls';
import { MathTex } from './MathTex';

interface LabWorkspaceProps {
  labId: LabId;
  params: LabParams;
  theme: ThemeMode;
  telemetry: WasmTelemetry | null;
  onSelectLab: (id: LabId) => void;
  onUpdateParams: <K extends LabId>(id: K, patch: Partial<LabParams[K]>) => void;
  onBackToAtlas: () => void;
  onToggleTheme: () => void;
  onOpenInspector: () => void;
  onToast: (msg: string) => void;
}

const SPEEDS = [0.25, 0.5, 1, 2, 4];

export function LabWorkspace({
  labId,
  params,
  theme,
  telemetry,
  onSelectLab,
  onUpdateParams,
  onBackToAtlas,
  onToggleTheme,
  onOpenInspector,
  onToast
}: LabWorkspaceProps) {
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number; panX: number; panY: number }>({
    active: false,
    x: 0,
    y: 0,
    panX: 0,
    panY: 0
  });

  const [computeVersion, setComputeVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(() => window.innerWidth >= 960);
  const [chartOpen, setChartOpen] = useState(true);
  const [zen, setZen] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2); // 1x
  const [animPhase, setAnimPhase] = useState(1); // 0..1 morph for matrix/3d
  const [view, setView] = useState<ViewTransform>({ panX: 0, panY: 0, zoom: 1 });
  const [hover, setHover] = useState<HoverPoint | null>(null);

  const speed = SPEEDS[speedIdx];
  const meta = LAB_META[labId];

  // Rebuild model ONLY via real C++ WASM calls when lab or committed run version changes
  const model = useMemo(() => {
    void computeVersion;
    return buildLabModel(labId, params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId, computeVersion]);

  const palette = useMemo(() => {
    void theme;
    return readPalette();
  }, [theme]);

  const useThree = useMemo(() => {
    if (model.error) return false;
    if (labId === 'linear' && params.linear.n === 3 && params.linear.viewMode === '3d') return true;
    if (labId === 'matrix' && params.matrix.n === 3 && params.matrix.viewMode === 'geom') return true;
    return false;
  }, [labId, model.error, params.linear.n, params.linear.viewMode, params.matrix.n, params.matrix.viewMode]);

  // Reset camera & playback when lab or recomputed model changes
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setView({ panX: 0, panY: 0, zoom: 1 });
    setDirty(false);
    const isMorphLab = (labId === 'matrix' && params.matrix.viewMode === 'geom');
    if (reduced || model.error) {
      setFrameIndex(Math.max(0, model.frameCount - 1));
      setAnimPhase(1);
      setPlaying(false);
    } else if (isMorphLab) {
      setFrameIndex(0);
      setAnimPhase(0);
      setPlaying(true);
    } else {
      setFrameIndex(0);
      setAnimPhase(1);
      setPlaying(model.frameCount > 1);
    }
  }, [labId, model, params.matrix.viewMode]);

  const handleControlUpdate = useCallback(
    <K extends LabId>(id: K, patch: Partial<LabParams[K]>, autoRun = false) => {
      onUpdateParams(id, patch);
      if (autoRun) {
        setTimeout(() => setComputeVersion((v) => v + 1), 0);
      } else {
        setDirty(true);
      }
    },
    [onUpdateParams]
  );

  // Playback loop
  useEffect(() => {
    if (!playing || model.error) return;
    let raf = 0;
    let last = performance.now();
    let accMs = 0;
    const isMorph = labId === 'matrix' && params.matrix.viewMode === 'geom';

    const tick = (now: number) => {
      const dt = clamp(now - last, 0, 80);
      last = now;
      if (isMorph) {
        setAnimPhase((prev) => {
          const next = prev + (dt * speed) / 1400;
          if (next >= 1) {
            setPlaying(false);
            return 1;
          }
          return next;
        });
      } else if (model.frameCount > 1) {
        accMs += dt * speed;
        if (accMs >= model.frameMs) {
          const steps = Math.floor(accMs / model.frameMs);
          accMs -= steps * model.frameMs;
          setFrameIndex((prev) => {
            const next = prev + steps;
            if (next >= model.frameCount - 1) {
              setPlaying(false);
              return model.frameCount - 1;
            }
            return next;
          });
        }
      } else {
        setPlaying(false);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, model.error, model.frameCount, model.frameMs, speed, labId, params.matrix.viewMode]);

  // Native non-passive wheel listener so preventDefault() never triggers passive-listener console errors
  useEffect(() => {
    if (useThree) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.88 : 1.14;
      setView((v) => ({ ...v, zoom: clamp(v.zoom * factor, 0.2, 80) }));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [useThree]);

  // Draw High-DPI Canvas 2D stage
  useEffect(() => {
    if (useThree) return;
    const canvas = canvasRef.current;
    const wrap = stageWrapRef.current;
    if (!canvas || !wrap) return;

    const render = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w <= 0 || h <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLabStage(
        {
          ctx,
          w,
          h,
          palette,
          frameIndex,
          frameCount: model.frameCount,
          animPhase,
          view,
          hover,
          zen
        },
        model
      );
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [useThree, palette, frameIndex, animPhase, view, hover, zen, model]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        if (labId === 'matrix' && params.matrix.viewMode === 'geom' && animPhase >= 1) {
          setAnimPhase(0);
          setPlaying(true);
        } else if (frameIndex >= model.frameCount - 1 && model.frameCount > 1) {
          setFrameIndex(0);
          setPlaying(true);
        } else {
          setPlaying((p) => !p);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setFrameIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setFrameIndex((i) => Math.min(model.frameCount - 1, i + 1));
      } else if (e.key === 'r' || e.key === 'R') {
        setView({ panX: 0, panY: 0, zoom: 1 });
        onToast('视图已回正');
      } else if (e.key === 'p' || e.key === 'P') {
        setZen((z) => !z);
      } else if (e.key === 'Escape') {
        if (zen) setZen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [labId, params.matrix.viewMode, animPhase, frameIndex, model.frameCount, zen, onToast]);

  const readout = useMemo(() => model.describeFrame(frameIndex), [model, frameIndex]);

  const handleTogglePlay = () => {
    if (model.error) return;
    if (labId === 'matrix' && params.matrix.viewMode === 'geom') {
      if (!playing && animPhase >= 1) setAnimPhase(0);
      setPlaying((p) => !p);
      return;
    }
    if (!playing && frameIndex >= model.frameCount - 1 && model.frameCount > 1) {
      setFrameIndex(0);
    }
    setPlaying((p) => !p);
  };

  const handleReplay = () => {
    if (model.error) return;
    setFrameIndex(0);
    if (labId === 'matrix' && params.matrix.viewMode === 'geom') setAnimPhase(0);
    setPlaying(true);
  };

  const handleCopyHero = async () => {
    const ok = await copyText(readout.copyValue);
    if (ok) {
      setCopiedResult(true);
      onToast('已复制高精度计算结果');
      setTimeout(() => setCopiedResult(false), 1600);
    }
  };

  const linearRes = (model.data as { response?: LinearBatchResponse } | null)?.response;
  const matrixRes = (model.data as { response?: MatrixBatchResponse } | null)?.response;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      {/* 52px Single-line Precision Top Bar */}
      <header className="relative z-30 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-glass)] px-3 backdrop-blur-md md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            id="backToAtlas"
            onClick={onBackToAtlas}
            aria-label="返回实验总览"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">总览</span>
          </button>

          <select
            aria-label="切换实验"
            value={labId}
            onChange={(e) => onSelectLab(e.target.value as LabId)}
            className="h-8 max-w-[170px] truncate rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[12.5px] font-semibold text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none sm:max-w-[230px]"
          >
            {LAB_ORDER.map((id) => (
              <option key={id} value={id}>
                {LAB_META[id].symbol} · {LAB_META[id].shortTitle}
              </option>
            ))}
          </select>

          <h1 className="hidden truncate text-[13.5px] font-bold text-[var(--ink)] lg:inline">
            {meta.title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Live WASM Compute Telemetry Badge */}
          <button
            type="button"
            id="openInspector"
            onClick={onOpenInspector}
            title="点击查看完整 C++ WASM 原生证据与构建指纹"
            className="hidden h-8 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] hover:border-[var(--signal-ok)]/60 transition-colors md:inline-flex"
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--signal-ok)]" />
            <Cpu className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <span className="mono-num text-[var(--ink-2)]">{telemetry?.method ?? 'info'}</span>
            <span className="mono-num font-semibold text-[var(--signal-ok)]">
              {telemetry ? `${telemetry.computeMs.toFixed(2)}ms` : '—'}
            </span>
            <span className="mono-num hidden text-[var(--ink-muted)] xl:inline">
              {telemetry ? `${telemetry.samplePoints}pts · ${formatBytes(telemetry.heapBytes)}` : ''}
            </span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            id="themeToggle"
            onClick={onToggleTheme}
            aria-label="切换暗曜石或浅色手稿主题"
            className="grid h-8 w-8 place-items-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
          >
            {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              id="exportMenuBtn"
              onClick={() => setExportOpen((o) => !o)}
              aria-label="导出图像或数据"
              className="grid h-8 w-8 place-items-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            {exportOpen && (
              <div
                onMouseLeave={() => setExportOpen(false)}
                className="hud-panel absolute right-0 top-10 z-50 flex w-36 flex-col gap-1 rounded-lg p-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    const ok = exportCanvasPng(useThree ? threeCanvasRef.current : canvasRef.current, `math_viz_${labId}.png`);
                    onToast(ok ? '已导出高清画布 PNG' : '当前视图不支持 PNG 导出');
                  }}
                  className="rounded px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                >
                  导出高清 PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    exportCsv(model.table.headers, model.table.rows.map((r) => r.cells), `math_viz_${labId}.csv`);
                    onToast('已导出计算步骤 CSV');
                  }}
                  className="rounded px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                >
                  导出步骤 CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    exportJson(model.rawPayload, `math_viz_${labId}.json`);
                    onToast('已导出原生回包 JSON');
                  }}
                  className="rounded px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                >
                  导出原始 JSON
                </button>
              </div>
            )}
          </div>

          {/* Zen Presentation Mode */}
          <button
            type="button"
            id="zenToggle"
            onClick={() => setZen((z) => !z)}
            title={zen ? '退出答辩演示禅模式 (P / Esc)' : '进入答辩演示禅模式 (P)'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${
              zen
                ? 'border-[var(--signal-primary)] bg-[var(--signal-primary-soft)] text-[var(--signal-primary)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
            }`}
          >
            {zen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{zen ? '退出演示' : '演示模式'}</span>
          </button>

          {/* Toggle Controls Panel */}
          {!zen && (
            <button
              type="button"
              id="controlsToggle"
              onClick={() => setControlsOpen((o) => !o)}
              aria-label={controlsOpen ? '收起参数面板' : '展开参数面板'}
              className="grid h-8 w-8 place-items-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
            >
              {controlsOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </header>

      {/* Main Split: Dominant Canvas Stage + Collapsible 340px Control Dock */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Dominant Mathematical Stage */}
        <div
          ref={stageWrapRef}
          className="relative flex-1 overflow-hidden bg-[var(--bg-canvas)]"
          onDoubleClick={() => {
            setView({ panX: 0, panY: 0, zoom: 1 });
            onToast('视角已复位');
          }}
        >
          {useThree ? (
            <ThreeStage
              mode={labId === 'linear' ? 'linear3d' : 'matrix3d'}
              linearData={labId === 'linear' ? linearRes : undefined}
              matrixData={labId === 'matrix' ? matrixRes : undefined}
              morphT={animPhase}
              palette={palette}
              canvasRefOut={(el) => { threeCanvasRef.current = el; }}
            />
          ) : (
            <canvas
              ref={canvasRef}
              id="stageCanvas"
              className="block h-full w-full cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                dragRef.current = {
                  active: true,
                  x: e.clientX,
                  y: e.clientY,
                  panX: view.panX,
                  panY: view.panY
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setHover({ px: e.clientX - rect.left, py: e.clientY - rect.top });
                if (dragRef.current.active) {
                  const dx = e.clientX - dragRef.current.x;
                  const dy = e.clientY - dragRef.current.y;
                  setView((v) => ({ ...v, panX: dragRef.current.panX + dx, panY: dragRef.current.panY + dy }));
                }
              }}
              onPointerUp={() => { dragRef.current.active = false; }}
              onPointerLeave={() => { dragRef.current.active = false; setHover(null); }}
            />
          )}

          {/* Reset Zoom button (appears only when zoomed/panned) */}
          {!useThree && (view.zoom !== 1 || view.panX !== 0 || view.panY !== 0) && (
            <button
              type="button"
              onClick={() => setView({ panX: 0, panY: 0, zoom: 1 })}
              className="hud-panel absolute right-4 top-4 z-10 inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--signal-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>复位 {view.zoom.toFixed(1)}×</span>
            </button>
          )}

          {/* Bottom-left Floating Hero Readout + Live KaTeX Formula (with compact mobile play controls) */}
          <div className="hud-panel pointer-events-auto absolute bottom-3 left-3 z-10 flex max-w-[min(365px,calc(100vw-24px))] flex-col gap-1 rounded-xl px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-medium text-[var(--ink-muted)]">{readout.label}</span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={playing ? '暂停' : '播放'}
                  className="grid h-6 w-6 place-items-center rounded bg-[var(--signal-primary)] text-[var(--signal-primary-ink)] xl:hidden"
                >
                  {playing ? <Pause className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleCopyHero}
                  aria-label="复制计算结果"
                  className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[10.5px] text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
                >
                  {copiedResult ? <Check className="h-3 w-3 text-[var(--signal-ok)]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedResult ? '已复制' : '复制'}</span>
                </button>
              </div>
            </div>
            <div
              id="primaryValue"
              className={`mono-num break-all text-[clamp(1.15rem,2vw,1.6rem)] font-bold leading-tight tracking-tight ${
                model.error ? 'text-[var(--signal-err)]' : 'text-[var(--ink)]'
              }`}
            >
              {readout.value}
            </div>
            <div className="max-w-full overflow-x-auto text-[11.5px] text-[var(--ink-2)]">
              <MathTex tex={readout.tex} />
            </div>
            <div className="truncate text-[10.5px] text-[var(--ink-muted)]">{readout.sub}</div>
          </div>

          {/* Bottom-center Director Transport Dock */}
          <div className="hud-panel absolute bottom-4 left-1/2 z-10 hidden -translate-x-1/2 flex-col gap-1.5 rounded-xl px-3 py-2 xl:flex">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="首帧"
                onClick={() => { setPlaying(false); setFrameIndex(0); }}
                className="grid h-7 w-7 place-items-center rounded text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="上一帧"
                onClick={() => { setPlaying(false); setFrameIndex((i) => Math.max(0, i - 1)); }}
                className="grid h-7 w-7 place-items-center rounded text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                id="togglePlay"
                aria-label={playing ? '暂停' : '播放'}
                onClick={handleTogglePlay}
                className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--signal-primary)] text-[var(--signal-primary-ink)] hover:brightness-105"
              >
                {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                aria-label="下一帧"
                onClick={() => { setPlaying(false); setFrameIndex((i) => Math.min(model.frameCount - 1, i + 1)); }}
                className="grid h-7 w-7 place-items-center rounded text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="直达终态"
                onClick={() => { setPlaying(false); setFrameIndex(Math.max(0, model.frameCount - 1)); setAnimPhase(1); }}
                className="grid h-7 w-7 place-items-center rounded text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="重播"
                onClick={handleReplay}
                className="grid h-7 w-7 place-items-center rounded text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="切换倍速"
                onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
                className="mono-num ml-1 h-7 rounded border border-[var(--border)] bg-[var(--surface-input)] px-2 text-[11px] font-semibold text-[var(--signal-primary)]"
              >
                {speed}×
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="mono-num w-11 text-[10px] text-[var(--ink-muted)]">
                {String(frameIndex + 1).padStart(2, '0')}/{String(model.frameCount).padStart(2, '0')}
              </span>
              <input
                id="timeline"
                type="range"
                className="precision-range w-44"
                min={0}
                max={Math.max(0, model.frameCount - 1)}
                step={1}
                disabled={model.frameCount <= 1 || !!model.error}
                value={frameIndex}
                onChange={(e) => {
                  setPlaying(false);
                  setFrameIndex(Number(e.target.value));
                }}
              />
            </div>
          </div>

          {/* Bottom-right Real-time Convergence Chart (4-way linked) */}
          {!zen && model.convergence && model.convergence.length > 0 && (
            <div className="absolute bottom-3 right-3 z-10 hidden md:block">
              {chartOpen ? (
                <ConvergenceChart
                  series={model.convergence}
                  frameIndex={frameIndex}
                  frameCount={model.frameCount}
                  onSelectFrame={(idx) => {
                    setPlaying(false);
                    setFrameIndex(idx);
                  }}
                  onCollapse={() => setChartOpen(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setChartOpen(true)}
                  className="hud-panel rounded-lg px-3 py-1.5 text-[11px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"
                >
                  展开收敛误差图
                </button>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Right Precision Control Dock */}
        <AnimatePresence initial={false}>
          {!zen && controlsOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              aria-label="实验参数与步骤日志"
              className="absolute bottom-0 right-0 top-0 z-20 shrink-0 overflow-hidden border-l border-[var(--border)] bg-[var(--surface)] shadow-2xl lg:static lg:shadow-none"
            >
              <div className="h-full w-[340px]">
                <LabControls
                  labId={labId}
                  params={params}
                  model={model}
                  frameIndex={frameIndex}
                  dirty={dirty}
                  onUpdate={handleControlUpdate}
                  onRun={() => setComputeVersion((v) => v + 1)}
                  onSelectFrame={(idx) => {
                    setPlaying(false);
                    setFrameIndex(idx);
                  }}
                />
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
