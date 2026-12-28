import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { ConfirmDialog, InspectorDialog } from './components/InspectorDialog';
import { LabWorkspace } from './components/LabWorkspace';
import { ModuleAtlas } from './components/ModuleAtlas';
import { createInitialParams, LAB_META } from './data/labs';
import { initializeWasm, setTelemetryListener } from './engine/wasmClient';
import type {
  AccountState,
  AppPhase,
  CoreInfo,
  LabId,
  LabParams,
  ThemeMode,
  WasmTelemetry
} from './types/math';

export default function App() {
  const [phase, setPhase] = useState<AppPhase>('boot');
  const [bootError, setBootError] = useState<string | null>(null);
  const [coreInfo, setCoreInfo] = useState<CoreInfo | null>(null);
  const [telemetry, setTelemetry] = useState<WasmTelemetry | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('obsidian');

  const [username, setUsername] = useState('');
  const [account, setAccount] = useState<AccountState>({
    mode: 'demo',
    name: '内置演示',
    handle: null,
    dirty: false,
    hasBackup: false
  });
  const [activeLab, setActiveLab] = useState<LabId>('pi');
  const [params, setParams] = useState<LabParams>(() => createInitialParams());

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    message: string;
    resolver: ((ok: boolean) => void) | null;
  }>({ open: false, message: '', resolver: null });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const requestConfirm = useCallback((message: string) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ open: true, message, resolver: resolve });
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'obsidian' ? 'paper' : 'obsidian';
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    setTelemetryListener(setTelemetry);
    initializeWasm()
      .then((info) => {
        setCoreInfo(info);
        setPhase('auth');
      })
      .catch((err) => {
        setBootError(err instanceof Error ? err.message : String(err));
      });
    return () => setTelemetryListener(null);
  }, []);

  const handleUpdateParams = useCallback(<K extends LabId>(id: K, patch: Partial<LabParams[K]>) => {
    setParams((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch }
    }));
  }, []);

  const handleSelectLab = useCallback((id: LabId) => {
    setActiveLab(id);
    setPhase('lab');
    document.title = `${LAB_META[id].shortTitle} · math_viz`;
  }, []);

  if (phase === 'boot') {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center gap-4 bg-[var(--bg)] p-6 text-center text-[var(--ink)]">
        <div className="grid h-14 w-14 place-items-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-2xl font-bold text-[var(--signal-primary)]">
          ∫
        </div>
        <h1 className="text-[20px] font-bold">
          {bootError ? 'WASM 核心初始化失败' : '正在初始化 C++ WebAssembly 核心'}
        </h1>
        <p className="max-w-[52ch] text-[13px] text-[var(--ink-2)]">
          {bootError ?? '正在从单文件内联内存加载纯 C++17 数学计算引擎，无需任何网络请求。'}
        </p>
        {bootError && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 h-9 rounded-lg bg-[var(--signal-primary)] px-4 text-[13px] font-bold text-[var(--signal-primary-ink)]"
          >
            重新加载
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {phase === 'auth' && (
        <AuthGate
          theme={theme}
          onToggleTheme={toggleTheme}
          account={account}
          onAccountChange={setAccount}
          onAuthenticated={(user) => {
            setUsername(user);
            setPhase('atlas');
          }}
          onToast={showToast}
          onRequestConfirm={requestConfirm}
        />
      )}

      {phase === 'atlas' && (
        <ModuleAtlas
          username={username}
          sourceHash={coreInfo?.sourceHash ?? ''}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSelectLab={handleSelectLab}
          onLogout={() => {
            setUsername('');
            setPhase('auth');
            document.title = 'math_viz · 数学谐振实验室';
          }}
        />
      )}

      {phase === 'lab' && (
        <LabWorkspace
          labId={activeLab}
          params={params}
          theme={theme}
          telemetry={telemetry}
          toast={toast}
          onSelectLab={handleSelectLab}
          onUpdateParams={handleUpdateParams}
          onBackToAtlas={() => {
            setPhase('atlas');
            document.title = 'math_viz · 数学谐振实验室';
          }}
          onToggleTheme={toggleTheme}
          onOpenInspector={() => setInspectorOpen(true)}
          onToast={showToast}
        />
      )}

      <InspectorDialog
        open={inspectorOpen}
        onOpenChange={setInspectorOpen}
        coreInfo={coreInfo}
        telemetry={telemetry}
        onToast={showToast}
      />

      <ConfirmDialog
        open={confirmState.open}
        message={confirmState.message}
        onResolve={(accepted) => {
          confirmState.resolver?.(accepted);
          setConfirmState({ open: false, message: '', resolver: null });
        }}
      />

      {/* Toast for auth & atlas views (in lab view it renders stage-centered inside LabWorkspace) */}
      {toast && phase !== 'lab' && (
        <div
          role="status"
          aria-live="polite"
          className="hud-panel pointer-events-none fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-32px)] -translate-x-1/2 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[12px] font-medium text-[var(--ink)]"
        >
          {toast}
        </div>
      )}
    </>
  );
}
