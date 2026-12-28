import * as Dialog from '@radix-ui/react-dialog';
import { Check, Copy, Cpu, X } from 'lucide-react';
import { useState } from 'react';
import type { CoreInfo, WasmTelemetry } from '../types/math';
import { copyText } from '../utils/export';
import { formatBytes } from '../utils/format';

interface InspectorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coreInfo: CoreInfo | null;
  telemetry: WasmTelemetry | null;
  onToast: (msg: string) => void;
}

export function InspectorDialog({
  open,
  onOpenChange,
  coreInfo,
  telemetry,
  onToast
}: InspectorDialogProps) {
  const [copied, setCopied] = useState(false);

  const jsonPreview = telemetry
    ? JSON.stringify(telemetry.rawResponse, null, 2).slice(0, 8000)
    : '尚无调用记录';

  const handleCopy = async () => {
    const ok = await copyText(
      `METHOD: ${telemetry?.method ?? 'info'}\nARGS: ${telemetry?.argsPreview ?? ''}\n\n${jsonPreview}`
    );
    if (ok) {
      setCopied(true);
      onToast('原生 WASM 回包已复制');
      setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('浏览器未允许复制，请手动选择文本');
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[86vh] w-[min(760px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl thin-scroll focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-input)] text-[var(--signal-primary)]">
                <Cpu className="h-4.5 w-4.5" />
              </span>
              <div>
                <Dialog.Title className="text-[17px] font-bold">
                  WASM 原生算力与证据链
                </Dialog.Title>
                <Dialog.Description className="text-[12px] text-[var(--ink-muted)]">
                  所有数学求解、采样与误差评估 100% 由 C++17 核心返回，零 JS 兜底。
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close
              aria-label="关闭"
              className="grid h-8 w-8 place-items-center rounded-md border border-[var(--border)] text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">当前导出方法</div>
              <div className="mono-num mt-0.5 truncate text-[13px] font-semibold text-[var(--signal-primary)]">
                {telemetry?.method ?? 'info'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">纯计算耗时</div>
              <div className="mono-num mt-0.5 text-[13px] font-semibold text-[var(--signal-ok)]">
                {telemetry ? `${telemetry.computeMs.toFixed(3)} ms` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">线性内存采样</div>
              <div className="mono-num mt-0.5 text-[13px] font-semibold text-[var(--signal-curve)]">
                {telemetry ? `${telemetry.samplePoints} pts` : '0 pts'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">WASM 堆占用</div>
              <div className="mono-num mt-0.5 text-[13px] font-semibold text-[var(--ink)]">
                {telemetry ? formatBytes(telemetry.heapBytes) : '—'}
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-input)] p-3 text-[12px]">
            <div className="flex flex-wrap justify-between gap-2 text-[var(--ink-muted)]">
              <span>工具链：{coreInfo?.toolchain ?? '—'}</span>
              <span>ABI：v{coreInfo?.api}.{coreInfo?.apiMinor ?? 0}</span>
              <span>源文件：{telemetry?.sourceFile ?? '—'}</span>
            </div>
            <div className="mono-num mt-1.5 break-all text-[11px] text-[var(--ink-2)]">
              SHA-256: {coreInfo?.sourceHash ?? '—'}
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2 text-[11px] text-[var(--ink-muted)]">
              <span className="mono-num truncate">
                {telemetry?.method}  {telemetry?.argsPreview}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex shrink-0 items-center gap-1 text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--signal-ok)]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? '已复制' : '复制回包'}</span>
              </button>
            </div>
            <pre className="mono-num thin-scroll max-h-[280px] overflow-auto p-3 text-[11.5px] leading-relaxed text-[var(--ink-2)]">
              {jsonPreview}
            </pre>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  message: string;
  onResolve: (accepted: boolean) => void;
}

export function ConfirmDialog({ open, message, onResolve }: ConfirmDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onResolve(false); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(440px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl focus:outline-none">
          <Dialog.Title className="text-[16px] font-bold">确认放弃未备份更改</Dialog.Title>
          <Dialog.Description className="mt-2 text-[13px] leading-relaxed text-[var(--ink-2)]">
            {message}
          </Dialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onResolve(false)}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--surface-input)] px-4 text-[13px] font-medium text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors"
            >
              继续保留
            </button>
            <button
              type="button"
              onClick={() => onResolve(true)}
              className="h-9 rounded-md bg-[var(--signal-err)] px-4 text-[13px] font-semibold text-white hover:opacity-90 transition-opacity"
            >
              确认放弃
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
