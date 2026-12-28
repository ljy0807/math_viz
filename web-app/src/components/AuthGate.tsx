import { motion } from 'framer-motion';
import {
  ArrowRight,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Moon,
  RotateCcw,
  Sparkles,
  Sun
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { authCopy, normalizeAccountBytes, persistSnapshotToHandle, tryLoadCandidateAccounts } from '../engine/accounts';
import {
  getDemoSnapshot,
  invokeFields,
  invokeNative,
  MAX_ACCOUNT_FILE_BYTES,
  readMemoryAccounts,
  writeMemoryAccounts
} from '../engine/wasmClient';
import type { AccountState, ThemeMode } from '../types/math';
import { readPalette, withAlpha } from '../utils/format';

interface AuthGateProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  account: AccountState;
  onAccountChange: (next: AccountState) => void;
  onAuthenticated: (username: string) => void;
  onToast: (msg: string) => void;
  onRequestConfirm: (message: string) => Promise<boolean>;
}

/**
 * Act I · Identity Gateway
 * Live background renders REAL C++ inscribed polygon geometry (pi.inscribed).
 */
export function AuthGate({
  theme,
  onToggleTheme,
  account,
  onAccountChange,
  onAuthenticated,
  onToast,
  onRequestConfirm
}: AuthGateProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success' | 'notice'; text: string } | null>(null);

  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [regClass, setRegClass] = useState('');
  const [regName, setRegName] = useState('');
  const [regPass, setRegPass] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  // Subtle C++-driven geometric blueprint animation behind Act I
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let t0 = performance.now();
    // Query real C++ pi.inscribed values for visual geometry rings
    const sidesList = [6, 12, 24, 48];
    const piRefs = sidesList.map((n) => invokeFields<{ value: number }>('pi.inscribed', [n], 'src/pi.cpp'));

    const draw = (now: number) => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pal = readPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      // Architectural dot grid
      ctx.fillStyle = pal.isPaper ? 'rgba(17,19,23,0.065)' : 'rgba(255,255,255,0.035)';
      for (let x = 24; x < w; x += 32) {
        for (let y = 24; y < h; y += 32) {
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Concentric inscribed C++ polygons rotating serenely on left-center axis
      const cx = w < 900 ? w * 0.5 : w * 0.34;
      const cy = h * 0.52;
      const maxR = Math.min(w, h) * 0.44;
      const elapsed = reduced ? 0 : (now - t0) * 0.00012;

      sidesList.forEach((sides, idx) => {
        const r = maxR * (0.42 + idx * 0.2);
        const angleOff = elapsed * (idx % 2 === 0 ? 1 : -0.65);
        ctx.save();
        ctx.strokeStyle =
          idx === 3
            ? withAlpha(pal.primary, pal.isPaper ? 0.36 : 0.32)
            : withAlpha(pal.curve, pal.isPaper ? 0.22 : 0.16 + idx * 0.03);
        ctx.lineWidth = idx === 3 ? 1.6 : 1;
        ctx.beginPath();
        for (let i = 0; i <= sides; i++) {
          const a = angleOff + (i * Math.PI * 2) / sides;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Subtle C++ approximation readout anchored at the bottom clear zone (never crossing the headline)
        const val = piRefs[idx]?.value;
        if (typeof val === 'number' && (idx === 1 || idx === 3)) {
          ctx.fillStyle = withAlpha(pal.inkMuted, 0.72);
          ctx.font = '500 10.5px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`n=${sides}  π≈${val.toFixed(6)}`, cx, cy + r + 15);
          ctx.textAlign = 'left';
        }
        ctx.restore();
      });

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [theme]);

  const clearPasswords = () => {
    setLoginPass('');
    setRegPass('');
    setRegClass('');
    setShowPass(false);
    setShowRegPass(false);
  };

  const handleQuickDemoEnter = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    await new Promise((r) => setTimeout(r, 0));
    const res = invokeFields('auth.login', ['student01', '202620262026'], 'src/main_menu.cpp');
    setBusy(false);
    if (res.status !== 0) {
      // If custom account file lacks student01, prefill and explain clearly
      setMode('login');
      setLoginUser('student01');
      setMessage({ type: 'error', text: '当前接入的账号文件不包含演示账号 student01，可恢复演示星图或输入有效账号。' });
      return;
    }
    onToast('已以演示身份 student01 进入实验室');
    onAuthenticated('student01');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMessage(null);

    if (mode === 'login') {
      if (!loginUser) {
        setMessage({ type: 'error', text: '请输入观测员代号。' });
        return;
      }
      if (!loginPass) {
        setMessage({ type: 'error', text: '请输入通行密钥。' });
        return;
      }
      setBusy(true);
      await new Promise((r) => setTimeout(r, 0));
      const res = invokeFields('auth.login', [loginUser, loginPass], 'src/main_menu.cpp');
      setBusy(false);
      if (res.status !== 0) {
        setLoginPass('');
        setMessage({ type: 'error', text: authCopy(res.status) });
        return;
      }
      onToast(`欢迎回来，${loginUser}`);
      onAuthenticated(loginUser);
      return;
    }

    if (!regClass) {
      setMessage({ type: 'error', text: '请输入班级口令。' });
      return;
    }
    if (!regName) {
      setMessage({ type: 'error', text: '请输入新观测员代号。' });
      return;
    }
    if (!regPass) {
      setMessage({ type: 'error', text: '请设置 12 位数字通行密钥。' });
      return;
    }
    setBusy(true);
    await new Promise((r) => setTimeout(r, 0));
    const res = invokeFields('auth.register', [regClass, regName, regPass], 'src/main_menu.cpp');
    if (res.status !== 0) {
      setBusy(false);
      setMessage({ type: 'error', text: authCopy(res.status) });
      return;
    }

    let nextAccount: AccountState = { ...account, dirty: true, hasBackup: false };
    let persistError = '';
    if (account.mode === 'writeback' && account.handle) {
      const capturedHandle = account.handle;
      const snapshot = readMemoryAccounts();
      try {
        await persistSnapshotToHandle(capturedHandle, snapshot);
        nextAccount = { ...nextAccount, dirty: false };
      } catch (err) {
        nextAccount = { ...nextAccount, mode: 'readonly', handle: null };
        persistError = err instanceof Error ? err.message : String(err);
      }
    }
    onAccountChange(nextAccount);
    setBusy(false);
    setMode('login');
    setLoginUser(regName);
    clearPasswords();
    if (persistError) {
      setMessage({
        type: 'error',
        text: `新账号已创建，但写回原文件失败：${persistError}。已降级只读，请立即导出备份。`
      });
    } else if (nextAccount.mode === 'writeback') {
      setMessage({ type: 'success', text: '注册成功，已安全写回原文件，请使用新身份登录。' });
    } else {
      setMessage({
        type: 'notice',
        text: '注册成功。当前修改仅保存在本次会话中，请导出备份以免刷新后丢失。'
      });
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      if (file.size > MAX_ACCOUNT_FILE_BYTES) {
        throw new Error('账号文件超过 2 MB 上限。');
      }
      const candidate = normalizeAccountBytes(new Uint8Array(await file.arrayBuffer()));
      const loaded = tryLoadCandidateAccounts(candidate);
      if (!loaded.ok) {
        setMessage({ type: 'error', text: `接入失败：${loaded.message} 原账号保持不变。` });
        return;
      }
      onAccountChange({
        mode: 'readonly',
        name: file.name || 'accounts.txt',
        handle: null,
        dirty: false,
        hasBackup: false
      });
      setLoginUser('');
      clearPasswords();
      setMessage({
        type: 'success',
        text: `已只读接入 ${file.name}（共 ${loaded.count} 个账号，已规范为 UTF-8/LF）。`
      });
      onToast('已接入本地账号文件（只读）');
    } catch (err) {
      setMessage({
        type: 'error',
        text: `接入失败：${err instanceof Error ? err.message : String(err)}`
      });
    }
  };

  const handleChooseFile = async () => {
    if (busy) return;
    setMessage(null);
    const picker = (window as unknown as { showOpenFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle[]> })
      .showOpenFilePicker;
    if (typeof picker !== 'function') {
      fileInputRef.current?.click();
      return;
    }
    try {
      const [handle] = await picker({
        multiple: false,
        types: [{ description: '文本账号文件', accept: { 'text/plain': ['.txt'] } }]
      });
      if (!handle) return;
      const file = await handle.getFile();
      if (file.size > MAX_ACCOUNT_FILE_BYTES) throw new Error('账号文件超过 2 MB 上限。');
      const candidate = normalizeAccountBytes(new Uint8Array(await file.arrayBuffer()));
      const loaded = tryLoadCandidateAccounts(candidate);
      if (!loaded.ok) {
        setMessage({ type: 'error', text: `接入失败：${loaded.message} 原账号保持不变。` });
        return;
      }
      onAccountChange({
        mode: 'writeback',
        name: handle.name || 'accounts.txt',
        handle,
        dirty: false,
        hasBackup: false
      });
      setLoginUser('');
      clearPasswords();
      setMessage({
        type: 'success',
        text: `已接入 ${handle.name}（可写回，共 ${loaded.count} 个账号）。`
      });
      onToast('已接入本地账号文件（自动写回）');
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'AbortError') return;
      if (e?.name === 'SecurityError' || e?.name === 'NotSupportedError') {
        fileInputRef.current?.click();
        return;
      }
      setMessage({ type: 'error', text: `无法打开文件：${e?.message ?? String(err)}` });
    }
  };

  const handleExport = () => {
    try {
      const bytes = readMemoryAccounts();
      const blob = new Blob([bytes as unknown as BlobPart], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'accounts-utf8.txt';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onAccountChange({ ...account, hasBackup: true });
      setMessage({ type: 'notice', text: '已生成 UTF-8 / LF 备份文件 accounts-utf8.txt。' });
      onToast('已导出 accounts-utf8.txt');
    } catch (err) {
      setMessage({ type: 'error', text: `导出失败：${err instanceof Error ? err.message : String(err)}` });
    }
  };

  const handleReset = async () => {
    if (busy) return;
    if (account.dirty && !account.hasBackup) {
      const ok = await onRequestConfirm('当前账号有尚未导出的会话更改，恢复演示将丢弃这些修改且不可撤销。确定继续吗？');
      if (!ok) return;
    }
    try {
      writeMemoryAccounts(getDemoSnapshot());
      const reload = invokeNative('auth.reload', '', 'src/main_menu.cpp');
      if (reload.status !== 0) throw new Error(String(reload.message ?? '恢复失败'));
      onAccountChange({ mode: 'demo', name: '内置演示', handle: null, dirty: false, hasBackup: false });
      setLoginUser('');
      clearPasswords();
      setMessage({ type: 'success', text: '已恢复内置公开演示账号。' });
      onToast('演示账号已恢复');
    } catch (err) {
      setMessage({ type: 'error', text: `恢复失败：${err instanceof Error ? err.message : String(err)}` });
    }
  };

  const sourceLabel =
    account.mode === 'writeback'
      ? `自动写回 · ${account.name}${account.dirty ? '（未保存）' : ''}`
      : account.mode === 'readonly'
        ? `只读接入 · ${account.name}${account.hasBackup ? '（已备份）' : account.dirty ? '（未保存）' : ''}`
        : `内置演示${account.dirty ? '（已修改）' : ''}`;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 h-full w-full" aria-hidden="true" />

      <header className="relative z-10 flex h-14 items-center justify-between px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-[13px] font-bold text-[var(--signal-primary)]">
            ∫
          </span>
          <span className="text-[15px] font-bold tracking-tight text-[var(--ink)]">math_viz</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="切换主题"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-glass)] px-3 text-[12px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
        >
          {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span>{theme === 'obsidian' ? '浅色手稿' : '暗曜石'}</span>
        </button>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 items-center gap-12 px-6 py-8 md:px-10 lg:grid-cols-[1.15fr_420px]">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-start gap-6"
        >
          <h1 className="max-w-[14ch] text-[clamp(2.8rem,6.2vw,5.2rem)] font-extrabold leading-[0.98] tracking-[-0.045em] text-[var(--ink)]">
            看见每一步数学计算
          </h1>
          <p className="max-w-[42ch] text-[15px] leading-relaxed text-[var(--ink-2)]">
            纯 C++17 WebAssembly 引擎本地实时演算。覆盖十一大数值分析与代数实验，支持双算法竞速、真实三维方程平面与四维公式曲线联动。
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              id="quickDemoEnter"
              disabled={busy}
              onClick={handleQuickDemoEnter}
              className="inline-flex h-11 items-center gap-2.5 rounded-lg bg-[var(--signal-primary)] px-5 text-[14px] font-bold text-[var(--signal-primary-ink)] shadow-lg hover:brightness-105 active:scale-[0.98] transition-transform"
            >
              <Sparkles className="h-4 w-4" />
              <span>使用演示身份直接进入</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.div>

        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          aria-label="账号认证"
          className="hud-panel w-full rounded-2xl p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-bold tracking-tight text-[var(--ink)]">观测员身份门禁</h2>
            <span className="mono-num text-[11px] text-[var(--ink-muted)]">ABI v2.3</span>
          </div>

          <div
            role="tablist"
            aria-label="登录或注册"
            className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-1"
          >
            <button
              id="loginTab"
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => { setMode('login'); setMessage(null); }}
              className={`h-8 rounded-md text-[13px] font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-2)]'
              }`}
            >
              登录
            </button>
            <button
              id="registerTab"
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => { setMode('register'); setMessage(null); }}
              className={`h-8 rounded-md text-[13px] font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-2)]'
              }`}
            >
              注册
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5" noValidate>
            {mode === 'login' ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ink-2)]">观测员代号</span>
                  <input
                    id="loginUser"
                    type="text"
                    autoComplete="username"
                    spellCheck={false}
                    placeholder="student01"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ink-2)]">通行密钥</span>
                  <div className="relative flex items-center">
                    <input
                      id="loginPass"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      inputMode="numeric"
                      placeholder="12 位数字密钥"
                      value={loginPass}
                      onChange={(e) => setLoginPass(e.target.value)}
                      className="mono-num h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-input)] pl-3 pr-10 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? '隐藏密码' : '显示密码'}
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-2 grid h-7 w-7 place-items-center rounded text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ink-2)]">班级口令</span>
                  <input
                    id="regClass"
                    type="password"
                    autoComplete="off"
                    placeholder="示例 MATH2026"
                    value={regClass}
                    onChange={(e) => setRegClass(e.target.value)}
                    className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ink-2)]">新用户名</span>
                  <input
                    id="regName"
                    type="text"
                    spellCheck={false}
                    placeholder="最多 32 字符，无空白"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ink-2)]">设置通行密钥</span>
                  <div className="relative flex items-center">
                    <input
                      id="regPass"
                      type={showRegPass ? 'text' : 'password'}
                      inputMode="numeric"
                      placeholder="恰好 12 位数字"
                      value={regPass}
                      onChange={(e) => setRegPass(e.target.value)}
                      className="mono-num h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-input)] pl-3 pr-10 text-[13px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showRegPass ? '隐藏密码' : '显示密码'}
                      onClick={() => setShowRegPass((s) => !s)}
                      className="absolute right-2 grid h-7 w-7 place-items-center rounded text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors"
                    >
                      {showRegPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
              </>
            )}

            {message && (
              <p
                role={message.type === 'error' ? 'alert' : 'status'}
                className={`rounded-lg border px-3 py-2 text-[12px] leading-relaxed ${
                  message.type === 'error'
                    ? 'border-[var(--signal-err)]/40 bg-[var(--signal-err-soft)] text-[var(--signal-err)]'
                    : message.type === 'success'
                      ? 'border-[var(--signal-ok)]/40 bg-[var(--signal-ok-soft)] text-[var(--signal-ok)]'
                      : 'border-[var(--signal-primary)]/40 bg-[var(--signal-primary-soft)] text-[var(--signal-primary)]'
                }`}
              >
                {message.text}
              </p>
            )}

            <button
              id="authSubmit"
              type="submit"
              disabled={busy}
              className="mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--ink)] text-[13px] font-semibold text-[var(--bg)] hover:opacity-92 transition-opacity"
            >
              <span>{busy ? '正在校验…' : mode === 'login' ? '登录实验室' : '注册并更新账号'}</span>
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-[12px] text-[var(--ink-muted)]">
              <span className="mono-num truncate">student01 / 202620262026</span>
              <button
                id="fillDemo"
                type="button"
                onClick={() => {
                  setLoginUser('student01');
                  setLoginPass('202620262026');
                  setMessage(null);
                }}
                className="shrink-0 font-medium text-[var(--signal-primary)] hover:underline"
              >
                填入示例
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
              <span id="accountSourceLabel" className="truncate">{sourceLabel}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                id="importAccounts"
                type="button"
                disabled={busy}
                onClick={handleChooseFile}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
              >
                <FolderOpen className="h-3 w-3" />
                <span>{account.mode === 'demo' ? '接入文件' : '更换文件'}</span>
              </button>
              <button
                id="exportAccounts"
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
              >
                <Download className="h-3 w-3" />
                <span>导出备份</span>
              </button>
              <button
                id="resetAccounts"
                type="button"
                disabled={busy || (account.mode === 'demo' && !account.dirty && !account.hasBackup)}
                onClick={handleReset}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-2)] hover:border-[var(--signal-err)]/50 hover:text-[var(--signal-err)] transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                <span>恢复演示</span>
              </button>
            </div>
          </div>
          <input
            ref={fileInputRef}
            id="accountFileInput"
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleImportFile(file);
            }}
          />
        </motion.section>
      </main>
    </div>
  );
}
