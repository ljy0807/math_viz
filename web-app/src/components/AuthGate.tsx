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
import { useRef, useState } from 'react';
import { authCopy, normalizeAccountBytes, persistSnapshotToHandle, tryLoadCandidateAccounts } from '../engine/accounts';
import {
  getDemoSnapshot,
  invokeFields,
  invokeNative,
  MAX_ACCOUNT_FILE_BYTES,
  readMemoryAccounts,
  writeMemoryAccounts
} from '../engine/wasmClient';
import { CosmicHero3D } from '../renderers/webgl/CosmicHero3D';
import type { AccountState, ThemeMode } from '../types/math';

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
 * Act I · Deep-Space Sapphire Identity Gateway
 * Full-bleed HDR UnrealBloomPass 3D Cosmic Mathematical Orrery + Poetic Display Title +
 * Frosted Sapphire Identity Console preserving 100% of accounts.txt 3-state semantics.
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
  const [ctaHovered, setCtaHovered] = useState(false);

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
      setMode('login');
      setLoginUser('student01');
      setMessage({ type: 'error', text: '当前接入的账号文件不包含演示账号 student01，可恢复演示或输入有效账号。' });
      return;
    }
    onToast('星门已开启 · 欢迎回来，student01');
    onAuthenticated('student01');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMessage(null);

    if (mode === 'login') {
      if (!loginUser) { setMessage({ type: 'error', text: '请输入观测员代号。' }); return; }
      if (!loginPass) { setMessage({ type: 'error', text: '请输入通行密钥。' }); return; }
      setBusy(true);
      await new Promise((r) => setTimeout(r, 0));
      const res = invokeFields('auth.login', [loginUser, loginPass], 'src/main_menu.cpp');
      setBusy(false);
      if (res.status !== 0) {
        setLoginPass('');
        setMessage({ type: 'error', text: authCopy(res.status) });
        return;
      }
      onToast(`星门已开启 · 欢迎回来，${loginUser}`);
      onAuthenticated(loginUser);
      return;
    }

    if (!regClass) { setMessage({ type: 'error', text: '请输入班级口令。' }); return; }
    if (!regName) { setMessage({ type: 'error', text: '请输入新观测员代号。' }); return; }
    if (!regPass) { setMessage({ type: 'error', text: '请设置 12 位数字通行密钥。' }); return; }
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
      if (file.size > MAX_ACCOUNT_FILE_BYTES) throw new Error('账号文件超过 2 MB 上限。');
      const candidate = normalizeAccountBytes(new Uint8Array(await file.arrayBuffer()));
      const loaded = tryLoadCandidateAccounts(candidate);
      if (!loaded.ok) {
        setMessage({ type: 'error', text: `接入失败：${loaded.message} 原账号保持不变。` });
        return;
      }
      onAccountChange({ mode: 'readonly', name: file.name || 'accounts.txt', handle: null, dirty: false, hasBackup: false });
      setLoginUser('');
      clearPasswords();
      setMessage({ type: 'success', text: `已只读接入 ${file.name}（共 ${loaded.count} 个账号，已规范为 UTF-8/LF）。` });
      onToast('已接入本地账号文件（只读）');
    } catch (err) {
      setMessage({ type: 'error', text: `接入失败：${err instanceof Error ? err.message : String(err)}` });
    }
  };

  const handleChooseFile = async () => {
    if (busy) return;
    setMessage(null);
    const picker = (window as unknown as { showOpenFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle[]> }).showOpenFilePicker;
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
      onAccountChange({ mode: 'writeback', name: handle.name || 'accounts.txt', handle, dirty: false, hasBackup: false });
      setLoginUser('');
      clearPasswords();
      setMessage({ type: 'success', text: `已接入 ${handle.name}（可写回，共 ${loaded.count} 个账号）。` });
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
    <div className="relative flex min-h-[100dvh] flex-col overflow-hidden">
      <CosmicHero3D theme={theme} boost={ctaHovered} />

      <header className="relative z-10 flex h-16 items-center justify-between px-6 md:px-10">
        <div className="flex items-center gap-3">
          <span className="brand-sigil" aria-hidden="true">
            <span className="brand-sigil-core" />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-[17px] font-extrabold tracking-tight text-[var(--ink)]">math_viz</span>
            <span className="text-[11px] tracking-[0.2em] text-[var(--ink-muted)]">数学谐振实验室</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 text-[11.5px] text-[var(--ink-2)] sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--signal-ok)] live-dot" />
            <span className="mono-num">C++17 WASM · ABI v2.3</span>
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="切换主题"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-glass)] px-3.5 text-[12px] font-medium text-[var(--ink-2)] backdrop-blur-md hover:border-[var(--signal-primary)] hover:text-[var(--ink)] transition-colors"
          >
            {theme === 'obsidian' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{theme === 'obsidian' ? '浅色手稿' : '深空蓝曜'}</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col justify-between gap-10 px-6 pb-8 pt-4 md:px-10 lg:flex-row lg:items-center lg:pb-10">
        {/* Poetic Monumental Cosmic Headline */}
        <motion.div
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative flex max-w-[680px] flex-col items-start gap-6"
        >
          {/* Soft atmospheric scrim so orbital ring nodes never dim headline/subtitle contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-28 -inset-y-24 -z-10"
            style={{
              background:
                theme === 'obsidian'
                  ? 'radial-gradient(ellipse closest-side at 46% 52%, rgba(3, 7, 18, 0.80) 0%, rgba(3, 7, 18, 0.42) 56%, rgba(3, 7, 18, 0) 100%)'
                  : 'radial-gradient(ellipse closest-side at 46% 52%, rgba(246, 243, 234, 0.86) 0%, rgba(246, 243, 234, 0.44) 56%, rgba(246, 243, 234, 0) 100%)'
            }}
          />
          <h1 className="text-[clamp(2.9rem,6vw,5.4rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-[var(--ink)]">
            让每一个数字，
            <br />
            <span className="poetic-accent">在光里</span>显形。
          </h1>
          <p className="max-w-[44ch] text-[15.5px] leading-relaxed text-[var(--ink-2)]">
            不是把答案堆在屏幕上，而是让计算本身化作可以凝视与操控的星图。输入参数即时联动，拖拽控制柄实时重算，全程由纯 C++17 核心驱动。
          </p>
          <div className="pt-1">
            <button
              type="button"
              id="quickDemoEnter"
              disabled={busy}
              onClick={handleQuickDemoEnter}
              onPointerEnter={() => setCtaHovered(true)}
              onPointerLeave={() => setCtaHovered(false)}
              className="hero-glow-btn inline-flex h-12 items-center gap-2.5 rounded-xl px-6 text-[14.5px] font-bold"
            >
              <Sparkles className="h-4 w-4" />
              <span>进入深空天文台 · 演示直入</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[12.5px] font-medium tracking-[0.04em] text-[var(--ink-muted)]">
            <span className="mono-num text-[var(--ink-2)]">11</span> 座实时计算舱 ·{' '}
            <span className="mono-num text-[var(--signal-curve)]">11</span> 组 WebGL2 三维星穹剧场 ·{' '}
            <span className="text-[var(--signal-primary)]">纯 C++17</span> 离线内核
          </p>
        </motion.div>

        {/* Floating Liquid-Glass Identity Monolith */}
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
            e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
          }}
          aria-label="账号认证"
          className="glass-monolith w-full shrink-0 rounded-2xl p-6 lg:w-[408px]"
        >
          <div className="relative z-10 flex items-center justify-between">
            <h2 className="text-[19px] font-bold tracking-tight text-[var(--ink)]">观测员认证</h2>
            <span className="grid h-8 w-8 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-input)] text-[var(--signal-primary)]">
              ✦
            </span>
          </div>

          <div
            role="tablist"
            aria-label="登录或注册"
            className="relative z-10 mt-4 grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-input)] p-1"
          >
            <button
              id="loginTab"
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => { setMode('login'); setMessage(null); }}
              className={`relative h-9 rounded-lg text-[13px] font-bold transition-colors ${
                mode === 'login' ? 'text-[#1F1507]' : 'text-[var(--ink-muted)] hover:text-[var(--ink-2)]'
              }`}
            >
              {mode === 'login' && (
                <motion.span
                  layoutId="authTabIndicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#FFE3AA] to-[#F3B15E] shadow-[0_6px_18px_rgba(243,177,94,0.32)]"
                />
              )}
              <span className="relative z-10">登录</span>
            </button>
            <button
              id="registerTab"
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => { setMode('register'); setMessage(null); }}
              className={`relative h-9 rounded-lg text-[13px] font-bold transition-colors ${
                mode === 'register' ? 'text-[#1F1507]' : 'text-[var(--ink-muted)] hover:text-[var(--ink-2)]'
              }`}
            >
              {mode === 'register' && (
                <motion.span
                  layoutId="authTabIndicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#FFE3AA] to-[#F3B15E] shadow-[0_6px_18px_rgba(243,177,94,0.32)]"
                />
              )}
              <span className="relative z-10">注册</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="relative z-10 mt-4 flex flex-col gap-3.5" noValidate>
            {mode === 'login' ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ink-2)]">观测员代号</span>
                  <input
                    id="loginUser"
                    type="text"
                    autoComplete="username"
                    spellCheck={false}
                    placeholder="例如 student01"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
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
                      className="mono-num h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-input)] pl-3.5 pr-10 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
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
                    className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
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
                    className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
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
                      className="mono-num h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-input)] pl-3.5 pr-10 text-[13px] text-[var(--ink)] focus:border-[var(--signal-primary)] focus:outline-none transition-colors"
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
                className={`rounded-xl border px-3 py-2 text-[12px] leading-relaxed ${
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
              className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--ink)] text-[13.5px] font-bold text-[var(--bg)] hover:opacity-92 active:scale-[0.985] transition-[opacity,transform]"
            >
              <span>{busy ? '正在校验…' : mode === 'login' ? '进入天文台' : '注册并更新账号'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-3.5 flex items-center justify-between rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-input)] px-3.5 py-2.5 text-[12px] text-[var(--ink-2)]">
              <span className="mono-num truncate">student01 / 202620262026</span>
              <button
                id="fillDemo"
                type="button"
                onClick={() => { setLoginUser('student01'); setLoginPass('202620262026'); setMessage(null); }}
                className="shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--signal-primary)] hover:border-[var(--signal-primary)] transition-colors"
              >
                填入示例
              </button>
            </div>
          )}

          <div className="mt-3.5 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
            <span id="accountSourceLabel" className="truncate text-[11px] text-[var(--ink-muted)]">
              {sourceLabel}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                id="importAccounts"
                type="button"
                disabled={busy}
                onClick={handleChooseFile}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
              >
                <FolderOpen className="h-3 w-3" />
                <span>{account.mode === 'demo' ? '接入文件' : '更换文件'}</span>
              </button>
              <button
                id="exportAccounts"
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors"
              >
                <Download className="h-3 w-3" />
                <span>导出备份</span>
              </button>
              <button
                id="resetAccounts"
                type="button"
                disabled={busy || (account.mode === 'demo' && !account.dirty && !account.hasBackup)}
                onClick={handleReset}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-2)] hover:border-[var(--signal-err)]/50 hover:text-[var(--signal-err)] transition-colors"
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
