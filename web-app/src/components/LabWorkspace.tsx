import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  Volume2,
  VolumeX
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LAB_META, LAB_ORDER, SECTORS } from '../data/labs';
import { buildLabModel, type ComputedLabModel } from '../engine/modelBuilder';
import { drawLabStage } from '../renderers/canvas2d';
import type { HoverPoint, InteractiveHandle, ViewTransform } from '../renderers/canvas2d/primitives';
import { NebulaBackdrop } from '../renderers/webgl/NebulaBackdrop';
import { ThreeStage, type CameraPreset, type ThreeMode } from '../renderers/webgl/ThreeStage';
import type {
  BigBatchResponse,
  BigIntStep,
  DerivativeBatchResponse,
  EBatchResponse,
  ExtremumBatchResponse,
  IntegralBatchResponse,
  LabId,
  LabParams,
  LinearBatchResponse,
  MatrixBatchResponse,
  PiBatchResponse,
  QuadraticBatchResponse,
  RadixBatchResponse,
  SectorId,
  ThemeMode,
  WasmTelemetry,
  ZeroBatchResponse
} from '../types/math';
import { copyText, exportCanvasPng, exportCsv, exportJson } from '../utils/export';
import { clamp, formatBytes, readPalette } from '../utils/format';
import { isSoundEnabled, playConvergenceChord, playScrubChime, setSoundEnabled } from '../utils/sound';
import { ConvergenceChart } from './ConvergenceChart';
import { LabControls, type UpdateCause } from './LabControls';
import { MathTex } from './MathTex';

interface LabWorkspaceProps {
  labId: LabId;
  params: LabParams;
  theme: ThemeMode;
  telemetry: WasmTelemetry | null;
  toast: string | null;
  onSelectLab: (id: LabId) => void;
  onUpdateParams: <K extends LabId>(id: K, patch: Partial<LabParams[K]>) => void;
  onBackToAtlas: () => void;
  onToggleTheme: () => void;
  onOpenInspector: () => void;
  onToast: (msg: string) => void;
}

const SPEEDS = [0.25, 0.5, 1, 2, 4];

const SECTOR_ACCENTS: Record<SectorId, string> = {
  spectrum: '#5CE1FF',
  analysis: '#5EF2C4',
  algebra: '#98B4FF',
  number: '#FFD180'
};

function isPartialToken(raw: string): boolean {
  const s = raw.trim();
  if (s === '' || s === '-' || s === '+' || s === '.' || s === '-.' || s === '+.') return true;
  if (/^[+-]?(\d+\.?\d*|\.\d+)[eE][+-]?$/.test(s)) return true;
  return false;
}

function hasPartialNumericInput(labId: LabId, params: LabParams): boolean {
  if (labId === 'integral') return isPartialToken(params.integral.a) || isPartialToken(params.integral.b);
  if (labId === 'derivative') return isPartialToken(params.derivative.x) || isPartialToken(params.derivative.h);
  if (labId === 'root') return isPartialToken(params.root.a) || isPartialToken(params.root.b);
  if (labId === 'extremum') return isPartialToken(params.extremum.a) || isPartialToken(params.extremum.b);
  if (labId === 'quadratic') {
    return isPartialToken(params.quadratic.a) || isPartialToken(params.quadratic.b) || isPartialToken(params.quadratic.c);
  }
  if (labId === 'linear') {
    const n = params.linear.n;
    for (let i = 0; i < n * n; i++) if (isPartialToken(params.linear.A[i] ?? '')) return true;
    for (let i = 0; i < n; i++) if (isPartialToken(params.linear.b[i] ?? '')) return true;
  }
  if (labId === 'matrix') {
    const n = params.matrix.n;
    for (let i = 0; i < n * n; i++) if (isPartialToken(params.matrix.A[i] ?? '')) return true;
    if (params.matrix.op !== 'power' && params.matrix.op !== 'transpose') {
      for (let i = 0; i < n * n; i++) if (isPartialToken(params.matrix.B[i] ?? '')) return true;
    }
    if (params.matrix.op === 'power' && params.matrix.exponent.trim() === '') return true;
  }
  if (labId === 'base') return params.base.number.trim() === '' || params.base.number.trim() === '-';
  if (labId === 'high') return params.high.expression.trim() === '';
  return false;
}

/**
 * Act III · Full-Bleed Spatial VisionOS Mathematical Observatory
 * - Edge-to-edge full-screen stage (1 active WebGL2 context: ThreeStage OR NebulaBackdrop)
 * - Floating top glass capsules, sleek 56px→196px collapsible left symbol dock, floating right controls
 * - 7 Cinema 3D modes (linear3d, matrix3d, e3d, high3d, integral3d, quadratic3d, pi3d)
 * - Dynamic aperture offset so every plot/sculpture centers cleanly between open floating HUD panels
 */
export function LabWorkspace({
  labId,
  params,
  theme,
  telemetry,
  toast,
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
    active: false, x: 0, y: 0, panX: 0, panY: 0
  });
  const handlesRef = useRef<InteractiveHandle[]>([]);
  const activeHandleRef = useRef<InteractiveHandle | null>(null);

  const causeRef = useRef<UpdateCause>('switch');
  const prevLabRef = useRef<LabId>(labId);
  const lastValidModelRef = useRef<ComputedLabModel | null>(null);

  const [viewportW, setViewportW] = useState(() => window.innerWidth);
  const [railExpanded, setRailExpanded] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(() => window.innerWidth >= 1024);
  const [chartOpen, setChartOpen] = useState(true);
  const [zen, setZen] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [hoverCursor, setHoverCursor] = useState<string>('grab');
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [prefer3D, setPrefer3D] = useState<Record<string, boolean>>({
    e: true,
    high: true,
    pi: false,
    integral: false,
    derivative: false,
    root: false,
    extremum: false,
    quadratic: false,
    base: false
  });
  const [cameraCmd, setCameraCmd] = useState<{ preset: CameraPreset; nonce: number } | null>(null);

  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2);
  const [animPhase, setAnimPhase] = useState(1);
  const [clockSec, setClockSec] = useState(0);
  const [view, setView] = useState<ViewTransform>({ panX: 0, panY: 0, zoom: 1 });
  const [hover, setHover] = useState<HoverPoint | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);

  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (prevLabRef.current !== labId) {
    prevLabRef.current = labId;
    causeRef.current = 'switch';
  }

  const speed = SPEEDS[speedIdx];
  const meta = LAB_META[labId];
  const labParamSlice = params[labId];
  const typingHint = useMemo(() => hasPartialNumericInput(labId, params), [labId, params]);

  const model = useMemo(() => {
    void replayNonce;
    if (typingHint && lastValidModelRef.current && lastValidModelRef.current.labId === labId) {
      return lastValidModelRef.current;
    }
    const next = buildLabModel(labId, params);
    lastValidModelRef.current = next;
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId, labParamSlice, typingHint, replayNonce]);

  const palette = useMemo(() => {
    void theme;
    return readPalette();
  }, [theme]);

  const isDesktop = viewportW >= 1024;
  const isWideRail = viewportW >= 1280;
  const insetLeft = zen || !isWideRail ? 0 : railExpanded ? 210 : 72;
  const insetRight = zen || !isDesktop || !controlsOpen ? 0 : 322;
  const stageOffsetX = (insetLeft - insetRight) * 0.5;

  const supports3DToggle =
    labId === 'e' || labId === 'high' || labId === 'integral' || labId === 'quadratic' ||
    labId === 'pi' || labId === 'derivative' || labId === 'root' || labId === 'extremum' || labId === 'base';

  const threeMode: ThreeMode | null = useMemo(() => {
    if (model.error) return null;
    if (labId === 'linear' && params.linear.n === 3 && params.linear.viewMode === '3d') return 'linear3d';
    if (labId === 'matrix' && params.matrix.n === 3 && params.matrix.viewMode === 'geom') return 'matrix3d';
    if (labId === 'e' && prefer3D.e) return 'e3d';
    if (labId === 'high' && prefer3D.high) return 'high3d';
    if (labId === 'integral' && prefer3D.integral) return 'integral3d';
    if (labId === 'quadratic' && prefer3D.quadratic) return 'quadratic3d';
    if (labId === 'pi' && prefer3D.pi) return 'pi3d';
    if (labId === 'derivative' && prefer3D.derivative) return 'derivative3d';
    if (labId === 'root' && prefer3D.root) return 'root3d';
    if (labId === 'extremum' && prefer3D.extremum) return 'extremum3d';
    if (labId === 'base' && prefer3D.base) return 'base3d';
    return null;
  }, [labId, model.error, params.linear.n, params.linear.viewMode, params.matrix.n, params.matrix.viewMode, prefer3D]);
  const useThree = threeMode !== null;

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cause = causeRef.current;
    causeRef.current = 'live';

    if (cause === 'switch') {
      setView({ panX: 0, panY: 0, zoom: 1 });
    }

    const isMorphLab = labId === 'matrix' && params.matrix.viewMode === 'geom';
    if (reduced || model.error) {
      setFrameIndex(Math.max(0, model.frameCount - 1));
      setAnimPhase(1);
      setPlaying(false);
    } else if (cause === 'live') {
      setFrameIndex(Math.max(0, model.frameCount - 1));
      setAnimPhase(1);
      setPlaying(false);
      playScrubChime(0.45 + ((model.frameCount % 6) * 0.08));
    } else if (isMorphLab) {
      setFrameIndex(0);
      setAnimPhase(0);
      setPlaying(true);
    } else {
      setFrameIndex(0);
      setAnimPhase(1);
      setPlaying(model.frameCount > 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labId, model, replayNonce]);

  const handleControlUpdate = useCallback(
    <K extends LabId>(id: K, patch: Partial<LabParams[K]>, cause: UpdateCause = 'live') => {
      causeRef.current = cause;
      onUpdateParams(id, patch);
    },
    [onUpdateParams]
  );

  const handleLivePatch = useCallback(
    <K extends LabId>(id: K, patch: Partial<LabParams[K]>) => {
      causeRef.current = 'live';
      onUpdateParams(id, patch);
    },
    [onUpdateParams]
  );

  const handleReplay = useCallback(() => {
    if (model.error) return;
    causeRef.current = 'replay';
    setReplayNonce((n) => n + 1);
  }, [model.error]);

  useEffect(() => {
    if (useThree) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    let raf = 0;
    const t0 = performance.now();
    let lastEmit = 0;
    const tick = (now: number) => {
      if (now - lastEmit >= 33) {
        lastEmit = now;
        setClockSec(Math.max(0, (now - t0) * 0.001));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [useThree]);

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
            playConvergenceChord();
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
              playConvergenceChord();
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
      const handles: InteractiveHandle[] = [];
      drawLabStage(
        {
          ctx, w, h, palette, frameIndex, frameCount: model.frameCount, animPhase, clockSec,
          view, hover, zen, insetLeft, insetRight, handles, activeHandleId: activeHandleRef.current?.id ?? null
        },
        model,
        handleLivePatch
      );
      handlesRef.current = handles;
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [useThree, palette, frameIndex, animPhase, clockSec, view, hover, zen, insetLeft, insetRight, model, handleLivePatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        if (labId === 'matrix' && params.matrix.viewMode === 'geom' && animPhase >= 1) {
          setAnimPhase(0); setPlaying(true);
        } else if (frameIndex >= model.frameCount - 1 && model.frameCount > 1) {
          setFrameIndex(0); setPlaying(true);
        } else {
          setPlaying((p) => !p);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault(); setPlaying(false); setFrameIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault(); setPlaying(false); setFrameIndex((i) => Math.min(model.frameCount - 1, i + 1));
      } else if (e.key === 'r' || e.key === 'R') {
        setView({ panX: 0, panY: 0, zoom: 1 }); onToast('视图已回正');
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

  const handleCopyHero = async () => {
    const ok = await copyText(readout.copyValue);
    if (ok) {
      setCopiedResult(true);
      onToast('已复制高精度计算结果');
      setTimeout(() => setCopiedResult(false), 1600);
    }
  };

  const findHitHandle = (px: number, py: number): InteractiveHandle | null => {
    for (const hd of handlesRef.current) {
      if (Math.hypot(px - hd.px, py - hd.py) <= hd.radius) return hd;
    }
    return null;
  };

  const linearRes = (model.data as { response?: LinearBatchResponse } | null)?.response;
  const matrixRes = (model.data as { response?: MatrixBatchResponse } | null)?.response;
  const eRes = (model.data as EBatchResponse | null) ?? undefined;
  const highRes = (model.data as { response: BigBatchResponse; steps: BigIntStep[]; expression: string } | null) ?? undefined;
  const integralRes = (model.data as { response?: IntegralBatchResponse } | null)?.response;
  const quadRes = (model.data as { response?: QuadraticBatchResponse } | null)?.response;
  const piRes = (model.data as { response?: PiBatchResponse } | null)?.response;
  const derivativeRes = (model.data as { response?: DerivativeBatchResponse } | null)?.response;
  const rootRes = (model.data as { response?: ZeroBatchResponse } | null)?.response;
  const extremumRes = (model.data as { response?: ExtremumBatchResponse } | null)?.response;
  const baseRes = labId === 'base' ? ((model.data as RadixBatchResponse | null) ?? undefined) : undefined;

  return (
    <div ref={stageWrapRef} className="fixed inset-0 h-screen w-screen overflow-hidden text-[var(--ink)]">
      {/* Static fallback gradient beneath WebGL */}
      <div className="cosmic-backdrop" aria-hidden="true" />

      {/* 100% Full-Bleed Live Stage: Strictly 1 Active WebGL2 Context */}
      <div
        className="fixed inset-0 z-0"
        onDoubleClick={() => {
          setView({ panX: 0, panY: 0, zoom: 1 });
          onToast('视角已复位');
        }}
      >
        {useThree && threeMode ? (
          <ThreeStage
            mode={threeMode}
            linearData={threeMode === 'linear3d' ? linearRes : undefined}
            matrixData={threeMode === 'matrix3d' ? matrixRes : undefined}
            eData={threeMode === 'e3d' ? eRes : undefined}
            eActiveIndex={frameIndex}
            highData={threeMode === 'high3d' ? highRes : undefined}
            highActiveIndex={frameIndex}
            integralData={
              threeMode === 'integral3d' && integralRes
                ? { response: integralRes, curve: model.curve, activeIndex: frameIndex }
                : undefined
            }
            quadraticData={
              threeMode === 'quadratic3d' && quadRes
                ? { response: quadRes, curve: model.curve }
                : undefined
            }
            piData={
              threeMode === 'pi3d' && piRes
                ? { response: piRes, activeIndex: frameIndex }
                : undefined
            }
            derivativeData={
              threeMode === 'derivative3d' && derivativeRes
                ? { response: derivativeRes, curve: model.curve, activeIndex: frameIndex }
                : undefined
            }
            rootData={
              threeMode === 'root3d' && rootRes
                ? { response: rootRes, curve: model.curve, activeIndex: frameIndex }
                : undefined
            }
            extremumData={
              threeMode === 'extremum3d' && extremumRes
                ? { response: extremumRes, curve: model.curve, activeIndex: frameIndex }
                : undefined
            }
            baseData={
              threeMode === 'base3d' && baseRes
                ? { response: baseRes, activeIndex: frameIndex }
                : undefined
            }
            morphT={animPhase}
            palette={palette}
            stageOffsetX={stageOffsetX}
            cameraCmd={cameraCmd}
            canvasRefOut={(el) => { threeCanvasRef.current = el; }}
          />
        ) : (
          <>
            <NebulaBackdrop theme={theme} accentHex={SECTOR_ACCENTS[meta.sector]} />
            <canvas
              ref={canvasRef}
              id="stageCanvas"
              className="fixed inset-0 z-[1] block h-full w-full"
              style={{ cursor: hoverCursor }}
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const px = e.clientX - rect.left;
                const py = e.clientY - rect.top;
                const hit = findHitHandle(px, py);
                if (hit) {
                  activeHandleRef.current = hit;
                  setHoverCursor(hit.cursor);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  return;
                }
                dragRef.current = { active: true, x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY };
                setHoverCursor('grabbing');
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const px = e.clientX - rect.left;
                const py = e.clientY - rect.top;
                setHover({ px, py });
                if (activeHandleRef.current) { activeHandleRef.current.onDrag(px, py); return; }
                if (dragRef.current.active) {
                  setView((v) => ({
                    ...v,
                    panX: dragRef.current.panX + (e.clientX - dragRef.current.x),
                    panY: dragRef.current.panY + (e.clientY - dragRef.current.y)
                  }));
                  return;
                }
                const hit = findHitHandle(px, py);
                setHoverCursor(hit ? hit.cursor : 'grab');
              }}
              onPointerUp={() => { activeHandleRef.current = null; dragRef.current.active = false; setHoverCursor('grab'); }}
              onPointerLeave={() => { activeHandleRef.current = null; dragRef.current.active = false; setHover(null); setHoverCursor('grab'); }}
            />
          </>
        )}
      </div>

      {/* Floating Borderless Top Glass Command Capsules (cosmos bleeds to y = 0!) */}
      <header className="pointer-events-none fixed left-0 right-0 top-0 z-40 flex h-[62px] items-center justify-between gap-2 px-3 md:px-3.5">
        <div className="liquid-glass pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-2xl px-2 py-1.5">
          {!zen && (
            <button
              type="button"
              id="railToggle"
              onClick={() => {
                if (isWideRail) setRailExpanded((o) => !o);
                else setMobileRailOpen((o) => !o);
              }}
              aria-label={railExpanded ? '收起星轨导航' : '展开星轨导航'}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
            >
              {railExpanded ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            id="backToAtlas"
            onClick={onBackToAtlas}
            aria-label="返回实验总览"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2 text-[12px] font-medium text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">星图</span>
          </button>

          <select
            aria-label="切换实验"
            value={labId}
            onChange={(e) => {
              causeRef.current = 'switch';
              onSelectLab(e.target.value as LabId);
            }}
            className="h-8 max-w-[148px] truncate rounded-xl border border-[var(--border)] bg-[var(--surface-input)] px-2 text-[12.5px] font-semibold text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none sm:max-w-[200px]"
          >
            {LAB_ORDER.map((id) => (
              <option key={id} value={id}>
                {LAB_META[id].symbol} · {LAB_META[id].shortTitle}
              </option>
            ))}
          </select>

          <h1 className="hidden truncate pr-2 text-[13px] font-bold text-[var(--ink)] lg:inline">
            {meta.title}
          </h1>
        </div>

        <div className="liquid-glass pointer-events-auto flex shrink-0 items-center gap-1 rounded-2xl px-2 py-1.5">
          <button
            type="button"
            id="openInspector"
            onClick={onOpenInspector}
            title="点击查看完整 C++ WASM 原生证据与构建指纹"
            className="hidden h-8 items-center gap-2 rounded-xl px-2.5 text-[11px] hover:bg-[var(--surface-elevated)] transition-colors md:inline-flex"
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--signal-ok)] live-dot" />
            <Cpu className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <span className="mono-num text-[var(--ink-2)]">{telemetry?.method ?? 'info'}</span>
            <span className="mono-num font-semibold text-[var(--signal-ok)]">
              {telemetry ? `${telemetry.computeMs.toFixed(2)}ms` : '—'}
            </span>
            <span className="mono-num hidden text-[var(--ink-muted)] xl:inline">
              {telemetry ? `${telemetry.samplePoints}pts · ${formatBytes(telemetry.heapBytes)}` : ''}
            </span>
          </button>

          <button
            type="button"
            id="audioToggle"
            onClick={() => {
              const next = !soundOn;
              setSoundEnabled(next);
              setSoundOn(next);
              onToast(next ? '已开启五声音阶谐振音效' : '已静音音效');
            }}
            aria-label={soundOn ? '关闭音效' : '开启谐振音效'}
            className={`grid h-8 w-8 place-items-center rounded-xl transition-colors ${
              soundOn
                ? 'bg-[var(--signal-primary-soft)] text-[var(--signal-primary)]'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            id="themeToggle"
            onClick={onToggleTheme}
            aria-label="切换暗曜石或浅色手稿主题"
            className="grid h-8 w-8 place-items-center rounded-xl text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
          >
            {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <div className="relative">
            <button
              type="button"
              id="exportMenuBtn"
              onClick={() => setExportOpen((o) => !o)}
              aria-label="导出图像或数据"
              className="grid h-8 w-8 place-items-center rounded-xl text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            {exportOpen && (
              <div
                onMouseLeave={() => setExportOpen(false)}
                className="liquid-glass absolute right-0 top-10 z-50 flex w-36 flex-col gap-1 rounded-xl p-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    const ok = exportCanvasPng(useThree ? threeCanvasRef.current : canvasRef.current, `math_viz_${labId}.png`);
                    onToast(ok ? '已导出高清画布 PNG' : '当前视图不支持 PNG 导出');
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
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
                  className="rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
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
                  className="rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                >
                  导出原始 JSON
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            id="zenToggle"
            onClick={() => setZen((z) => !z)}
            title={zen ? '退出答辩演示禅模式 (P / Esc)' : '进入答辩演示禅模式 (P)'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-medium transition-colors ${
              zen
                ? 'bg-[var(--signal-primary-soft)] text-[var(--signal-primary)]'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            {zen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{zen ? '退出演示' : '演示模式'}</span>
          </button>

          {!zen && (
            <button
              type="button"
              id="controlsToggle"
              onClick={() => setControlsOpen((o) => !o)}
              aria-label={controlsOpen ? '收起参数面板' : '展开参数面板'}
              className="grid h-8 w-8 place-items-center rounded-xl text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
            >
              {controlsOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </header>

      {/* Left Spatial Floating Symbol Dock (56px compact → 196px expanded on xl+) */}
      {!zen && (isWideRail || mobileRailOpen) && (
        <nav
          aria-label="实验星轨导航"
          className={`spatial-rail fixed bottom-3 left-3 top-[66px] z-30 overflow-hidden rounded-2xl ${
            isWideRail ? (railExpanded ? 'w-[196px]' : 'w-[56px]') : 'w-[196px]'
          }`}
        >
          <div className="thin-scroll flex h-full flex-col gap-2 overflow-y-auto p-2">
            {SECTORS.map((sec) => {
              const acc = SECTOR_ACCENTS[sec.id];
              const showLabels = railExpanded || !isWideRail;
              return (
                <div key={sec.id} className="flex flex-col gap-1">
                  {showLabels ? (
                    <div className="flex items-center gap-1.5 px-2 pb-0.5 text-[10.5px] font-semibold tracking-[0.06em] text-[var(--ink-muted)]">
                      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acc }} />
                      <span>{sec.title}</span>
                    </div>
                  ) : (
                    <div className="mx-auto my-0.5 h-px w-5 bg-[var(--border)]" />
                  )}
                  {sec.ids.map((id) => {
                    const m = LAB_META[id];
                    const active = id === labId;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-rail-lab={id}
                        title={m.shortTitle}
                        onClick={() => {
                          causeRef.current = 'switch';
                          onSelectLab(id);
                          setMobileRailOpen(false);
                        }}
                        className={`relative flex items-center gap-2.5 rounded-xl p-1.5 text-left text-[12.5px] font-medium transition-colors ${
                          showLabels ? 'px-2' : 'justify-center'
                        } ${
                          active
                            ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                            : 'text-[var(--ink-2)] hover:bg-[var(--surface-input)] hover:text-[var(--ink)]'
                        }`}
                        style={active ? { boxShadow: `inset 2px 0 0 ${acc}, 0 4px 16px rgba(0,0,0,0.32)` } : undefined}
                      >
                        <span
                          className="mono-num grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[13.5px] font-bold"
                          style={{
                            backgroundColor: active ? `${acc}28` : 'transparent',
                            color: active ? acc : 'var(--ink-muted)'
                          }}
                        >
                          {m.symbol}
                        </span>
                        {showLabels && <span className="truncate">{m.shortTitle}</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </nav>
      )}

      {/* Right Floating Liquid-Glass Control & Log Panel */}
      <AnimatePresence initial={false}>
        {!zen && controlsOpen && (
          <motion.aside
            initial={{ x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            aria-label="实验参数与步骤日志"
            className="liquid-glass fixed bottom-3 right-3 top-[66px] z-30 w-[306px] overflow-hidden rounded-2xl"
          >
            <LabControls
              labId={labId}
              params={params}
              model={model}
              frameIndex={frameIndex}
              typingHint={typingHint}
              onUpdate={handleControlUpdate}
              onReplay={handleReplay}
              onSelectFrame={(idx) => { setPlaying(false); setFrameIndex(idx); }}
            />
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Top-right 3D/2D Mode Switcher Pill anchored cleanly inside the open aperture */}
      {supports3DToggle && !model.error && (
        <div
          className="liquid-glass fixed z-20 flex gap-1 rounded-xl p-1"
          style={{ right: insetRight + 14, top: 68 }}
        >
          <button
            type="button"
            aria-pressed={!!prefer3D[labId]}
            onClick={() => setPrefer3D((p) => ({ ...p, [labId]: true }))}
            className={`h-7 rounded-lg px-2.5 text-[11.5px] font-semibold transition-colors ${
              prefer3D[labId]
                ? 'bg-[var(--signal-primary)] text-[var(--signal-primary-ink)]'
                : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            3D 星穹
          </button>
          <button
            type="button"
            aria-pressed={!prefer3D[labId]}
            onClick={() => setPrefer3D((p) => ({ ...p, [labId]: false }))}
            className={`h-7 rounded-lg px-2.5 text-[11.5px] font-semibold transition-colors ${
              !prefer3D[labId]
                ? 'bg-[var(--signal-primary)] text-[var(--signal-primary-ink)]'
                : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            2D 剖析
          </button>
        </div>
      )}

      {/* Reset Zoom Pill (2D) or Compact Camera Preset Pill (3D) */}
      {useThree && !model.error && (
        <div
          className="liquid-glass fixed z-20 hidden gap-1 rounded-xl p-1 sm:flex"
          style={{ right: insetRight + 14, top: supports3DToggle ? 114 : 68 }}
        >
          {([
            { id: 'orbit', label: '环绕' },
            { id: 'top', label: '俯视' },
            { id: 'reset', label: '复位' }
          ] as { id: CameraPreset; label: string }[]).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setCameraCmd((c) => ({ preset: btn.id, nonce: (c?.nonce ?? 0) + 1 }))}
              className="h-6 rounded-lg px-2 text-[10.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
            >
              {btn.label}
            </button>
          ))}
        </div>
      )}

      {!useThree && (view.zoom !== 1 || view.panX !== 0 || view.panY !== 0) && (
        <button
          type="button"
          onClick={() => setView({ panX: 0, panY: 0, zoom: 1 })}
          className="liquid-glass fixed z-20 inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--signal-primary)]"
          style={{ right: insetRight + 14, top: supports3DToggle ? 114 : 68 }}
        >
          <RotateCcw className="h-3 w-3" />
          <span>复位 {view.zoom.toFixed(1)}×</span>
        </button>
      )}

      {/* Aperture-centered ephemeral toast (clean gap above hero on mobile!) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="liquid-glass pointer-events-none fixed z-30 max-w-[calc(100vw-24px)] -translate-x-1/2 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-[12px] font-medium text-[var(--ink)] bottom-[122px] xl:bottom-[94px]"
          style={{ left: `calc(50% + ${stageOffsetX}px)` }}
        >
          {toast}
        </div>
      )}

      {/* Bottom Floating HUD Aperture Strip: Hero Readout · Transport Dock · Convergence Chart */}
      <div
        className="pointer-events-none fixed bottom-3 z-20 flex items-end justify-between gap-2.5 px-3"
        style={{ left: insetLeft, right: insetRight }}
      >
        {/* Luminous Hero Readout + Live KaTeX Formula */}
        <div className={`liquid-glass pointer-events-auto flex flex-col gap-1 rounded-2xl px-3.5 py-2.5 ${zen ? 'max-w-[min(420px,calc(100vw-24px))]' : 'max-w-[min(302px,calc(100vw-24px))] 2xl:max-w-[360px]'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-[var(--ink-muted)]">{readout.label}</span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={playing ? '暂停' : '播放'}
                className="grid h-6 w-6 place-items-center rounded-lg bg-[var(--signal-primary)] text-[var(--signal-primary-ink)] xl:hidden"
              >
                {playing ? <Pause className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={handleCopyHero}
                aria-label="复制计算结果"
                className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[10.5px] text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)] transition-colors"
              >
                {copiedResult ? <Check className="h-3 w-3 text-[var(--signal-ok)]" /> : <Copy className="h-3 w-3" />}
                <span>{copiedResult ? '已复制' : '复制'}</span>
              </button>
            </div>
          </div>
          <div
            id="primaryValue"
            className={`mono-num break-all font-bold leading-tight tracking-tight ${
              zen ? 'text-[clamp(1.6rem,2.7vw,2.35rem)]' : 'text-[clamp(1.25rem,1.8vw,1.72rem)] 2xl:text-[1.95rem]'
            } ${model.error ? 'text-[var(--signal-err)]' : 'text-[var(--ink)]'}`}
            style={!model.error && theme === 'obsidian' ? { textShadow: '0 0 26px rgba(255, 224, 160, 0.34)' } : undefined}
          >
            {readout.value}
          </div>
          <div className="max-w-full overflow-x-auto text-[11.5px] text-[var(--ink-2)]">
            <MathTex tex={readout.tex} />
          </div>
          <div className="truncate text-[10.5px] text-[var(--ink-muted)]">{readout.sub}</div>
        </div>

        {/* Glowing Orbital Transport & Timeline Dock */}
        <div className="liquid-glass pointer-events-auto hidden flex-col gap-1.5 rounded-2xl px-2.5 py-2 xl:flex">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="首帧"
              onClick={() => { setPlaying(false); setFrameIndex(0); }}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="上一帧"
              onClick={() => { setPlaying(false); setFrameIndex((i) => Math.max(0, i - 1)); }}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              id="togglePlay"
              aria-label={playing ? '暂停' : '播放'}
              onClick={handleTogglePlay}
              className="hero-glow-btn grid h-9 w-9 place-items-center rounded-xl"
            >
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              aria-label="下一帧"
              onClick={() => { setPlaying(false); setFrameIndex((i) => Math.min(model.frameCount - 1, i + 1)); }}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="直达终态"
              onClick={() => { setPlaying(false); setFrameIndex(Math.max(0, model.frameCount - 1)); setAnimPhase(1); }}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="重播"
              onClick={handleReplay}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ink-2)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="切换倍速"
              onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              className="mono-num ml-1 h-7 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-2 text-[11px] font-semibold text-[var(--signal-primary)]"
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
              className="precision-range w-36 2xl:w-44"
              min={0}
              max={Math.max(0, model.frameCount - 1)}
              step={1}
              disabled={model.frameCount <= 1 || !!model.error}
              value={frameIndex}
              onChange={(e) => { setPlaying(false); setFrameIndex(Number(e.target.value)); }}
            />
          </div>
        </div>

        {/* Real-time Convergence Chart (4-way linked) */}
        <div className="pointer-events-auto hidden md:block">
          {!zen && model.convergence && model.convergence.length > 0 ? (
            chartOpen ? (
              <ConvergenceChart
                series={model.convergence}
                frameIndex={frameIndex}
                frameCount={model.frameCount}
                onSelectFrame={(idx) => { setPlaying(false); setFrameIndex(idx); }}
                onCollapse={() => setChartOpen(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setChartOpen(true)}
                className="liquid-glass rounded-xl px-3 py-1.5 text-[11px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"
              >
                展开收敛误差图
              </button>
            )
          ) : (
            <div className="w-[10px]" />
          )}
        </div>
      </div>
    </div>
  );
}
