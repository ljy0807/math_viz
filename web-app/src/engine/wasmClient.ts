import type { CoreInfo, CurveData, WasmTelemetry } from '../types/math';

interface EmscriptenCore {
  ccall: (
    ident: string,
    returnType: string,
    argTypes: string[],
    args: (string | number)[]
  ) => string | number;
  FS: {
    readFile: (path: string) => Uint8Array;
    writeFile: (path: string, data: Uint8Array) => void;
  };
  HEAPF64: Float64Array;
  HEAPU8: Uint8Array;
}

declare global {
  interface Window {
    createNativeCore?: (opts?: {
      print?: (text: string) => void;
      printErr?: (text: string) => void;
    }) => Promise<EmscriptenCore>;
  }
}

export const ACCOUNTS_PATH = '/data/accounts.txt';
export const MAX_ACCOUNT_FILE_BYTES = 2 * 1024 * 1024;
export const EXPECTED_PRODUCT = 'math_viz';
export const EXPECTED_API = 2;

let coreInstance: EmscriptenCore | null = null;
let cachedInfo: CoreInfo | null = null;
let demoSnapshot: Uint8Array | null = null;
let telemetryListener: ((t: WasmTelemetry) => void) | null = null;
let lastTelemetry: WasmTelemetry | null = null;

export function setTelemetryListener(fn: ((t: WasmTelemetry) => void) | null): void {
  telemetryListener = fn;
}

export function getLastTelemetry(): WasmTelemetry | null {
  return lastTelemetry;
}

export function getCoreInfo(): CoreInfo | null {
  return cachedInfo;
}

export function getHeapBytes(): number {
  return coreInstance?.HEAPU8 ? coreInstance.HEAPU8.byteLength : 0;
}

function recordTelemetry(entry: WasmTelemetry): void {
  lastTelemetry = entry;
  if (telemetryListener) telemetryListener(entry);
}

export async function initializeWasm(): Promise<CoreInfo> {
  if (coreInstance && cachedInfo) return cachedInfo;
  if (typeof window.createNativeCore !== 'function') {
    throw new Error('未检测到内联 WASM 核心 createNativeCore；本应用禁止前端 JS 算法降级，请重新执行构建脚本。');
  }
  const t0 = performance.now();
  coreInstance = await window.createNativeCore({
    print() {},
    printErr() {}
  });
  const infoText = String(coreInstance.ccall('mv_dispatch', 'string', ['string', 'string'], ['info', '']));
  const info = JSON.parse(infoText) as CoreInfo;
  const elapsed = performance.now() - t0;

  if (info.status !== 0 || info.api !== EXPECTED_API || info.product !== EXPECTED_PRODUCT) {
    coreInstance = null;
    throw new Error('原生 WASM ABI 校验失败：' + JSON.stringify(info));
  }

  const metaEl = document.querySelector<HTMLMetaElement>('meta[name="math-viz-source"]');
  const metaHash = metaEl?.content ?? '';
  if (!/^[a-f0-9]{64}$/.test(metaHash) || info.sourceHash !== metaHash) {
    coreInstance = null;
    throw new Error('C++ 源码指纹不一致：页面内联核心无法证明来自当前构建。');
  }

  cachedInfo = info;
  demoSnapshot = new Uint8Array(coreInstance.FS.readFile(ACCOUNTS_PATH));
  const reload = invokeNative('auth.reload', '', 'src/main_menu.cpp');
  if (reload.status !== 0) {
    throw new Error('内置演示账号加载失败：' + String(reload.message ?? reload.status));
  }

  recordTelemetry({
    method: 'info',
    argsPreview: '(bootstrap)',
    computeMs: Number(elapsed.toFixed(3)),
    samplePoints: 0,
    heapBytes: getHeapBytes(),
    sourceFile: 'wasm/math_viz_glue.cpp',
    status: 0,
    rawResponse: info
  });

  return info;
}

export function invokeNative<T = Record<string, unknown>>(
  method: string,
  args = '',
  sourceFile = 'wasm/math_viz_glue.cpp',
  samplePointsHint = 0
): T & { status: number; message?: string; error?: string } {
  if (!coreInstance) {
    return { status: 126, message: '原生 WASM 核心尚未就绪' } as T & { status: number; message?: string };
  }
  const t0 = performance.now();
  try {
    const raw = String(coreInstance.ccall('mv_dispatch', 'string', ['string', 'string'], [method, args]));
    const parsed = JSON.parse(raw) as T & { status: number; message?: string; error?: string };
    const computeMs = Number((performance.now() - t0).toFixed(3));
    if (method !== 'info' || !lastTelemetry) {
      const preview = args.length > 160 ? args.slice(0, 160) + '…' : args.replace(/\t/g, ' | ');
      recordTelemetry({
        method,
        argsPreview: preview,
        computeMs,
        samplePoints: samplePointsHint,
        heapBytes: getHeapBytes(),
        sourceFile,
        status: parsed.status,
        rawResponse: parsed
      });
    }
    return parsed;
  } catch (err) {
    return {
      status: 126,
      message: '原生 WASM 调用异常：' + (err instanceof Error ? err.message : String(err))
    } as T & { status: number; message?: string };
  }
}

export function invokeFields<T = Record<string, unknown>>(
  method: string,
  fields: (string | number)[],
  sourceFile?: string,
  samplePointsHint = 0
): T & { status: number; message?: string; error?: string } {
  return invokeNative<T>(method, fields.map(String).join('\t'), sourceFile, samplePointsHint);
}

/**
 * Zero-copy curve sampling straight out of WASM linear memory (HEAPF64).
 * familyId: 0 = integrand, 1 = extremum, 2 = zero
 */
export function sampleCurveF64(
  familyId: 0 | 1 | 2,
  fnId: number,
  xmin: number,
  xmax: number,
  count: number
): CurveData {
  if (!coreInstance) {
    return { points: new Float64Array(0), count: 0 };
  }
  const t0 = performance.now();
  const written = Number(
    coreInstance.ccall(
      'mv_sample_curve_f64',
      'number',
      ['number', 'number', 'number', 'number', 'number'],
      [familyId, fnId, xmin, xmax, count]
    )
  );
  if (written <= 0) return { points: new Float64Array(0), count: 0 };
  const ptr = Number(coreInstance.ccall('mv_curve_buffer_ptr', 'number', [], []));
  const floatOffset = ptr >>> 3;
  // Clone the typed-array slice so subsequent WASM calls or memory growth cannot detach/overwrite it.
  const slice = coreInstance.HEAPF64.slice(floatOffset, floatOffset + written * 2);
  const ms = Number((performance.now() - t0).toFixed(3));
  if (lastTelemetry) {
    recordTelemetry({
      ...lastTelemetry,
      computeMs: Number((lastTelemetry.computeMs + ms).toFixed(3)),
      samplePoints: lastTelemetry.samplePoints + written,
      heapBytes: getHeapBytes()
    });
  }
  return { points: slice, count: written };
}

export function sampleQuadraticF64(
  a: number,
  b: number,
  c: number,
  xmin: number,
  xmax: number,
  count: number
): CurveData {
  if (!coreInstance) {
    return { points: new Float64Array(0), count: 0 };
  }
  const t0 = performance.now();
  const written = Number(
    coreInstance.ccall(
      'mv_sample_quadratic_f64',
      'number',
      ['number', 'number', 'number', 'number', 'number', 'number'],
      [a, b, c, xmin, xmax, count]
    )
  );
  if (written <= 0) return { points: new Float64Array(0), count: 0 };
  const ptr = Number(coreInstance.ccall('mv_curve_buffer_ptr', 'number', [], []));
  const floatOffset = ptr >>> 3;
  const slice = coreInstance.HEAPF64.slice(floatOffset, floatOffset + written * 2);
  const ms = Number((performance.now() - t0).toFixed(3));
  if (lastTelemetry) {
    recordTelemetry({
      ...lastTelemetry,
      computeMs: Number((lastTelemetry.computeMs + ms).toFixed(3)),
      samplePoints: lastTelemetry.samplePoints + written,
      heapBytes: getHeapBytes()
    });
  }
  return { points: slice, count: written };
}

export function readMemoryAccounts(): Uint8Array {
  if (!coreInstance) throw new Error('WASM 核心尚未初始化');
  return new Uint8Array(coreInstance.FS.readFile(ACCOUNTS_PATH));
}

export function writeMemoryAccounts(bytes: Uint8Array): void {
  if (!coreInstance) throw new Error('WASM 核心尚未初始化');
  coreInstance.FS.writeFile(ACCOUNTS_PATH, bytes);
}

export function getDemoSnapshot(): Uint8Array {
  if (!demoSnapshot) throw new Error('演示快照不可用');
  return new Uint8Array(demoSnapshot);
}
