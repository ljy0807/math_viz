import {
  invokeNative,
  MAX_ACCOUNT_FILE_BYTES,
  readMemoryAccounts,
  writeMemoryAccounts
} from './wasmClient';

export function authCopy(status: number): string {
  const table: Record<number, string> = {
    0: '认证成功。',
    1: '账号数据文件不可用，请检查文件是否存在。',
    2: '账号文件格式无效：首行应为班级口令，之后每行为“用户名 密钥”。',
    3: '班级口令不正确，请重新核对。',
    4: '用户名不能为空、不能超过 32 个字符，也不能包含空白或控制字符。',
    5: '该观测员代号已被占用。',
    6: '通行密钥需为恰好 12 位数字。',
    7: '本地账号已达 100 个上限，无法继续注册。',
    8: '账号文件写入失败，请检查原文件是否可写。',
    9: '用户名或通行密钥不正确。'
  };
  return table[status] ?? '原生核心返回了未知状态码。';
}

export function normalizeAccountBytes(input: Uint8Array): Uint8Array {
  if (input.length === 0) throw new Error('文件为空，没有可接入的账号数据。');
  if (input.length > MAX_ACCOUNT_FILE_BYTES) {
    throw new Error('账号文件超过 2 MB 上限，已保持原账号不变。');
  }
  let start = 0;
  if (input.length >= 3 && input[0] === 0xef && input[1] === 0xbb && input[2] === 0xbf) {
    start = 3;
  }
  let utf8Decoder: TextDecoder | null = null;
  let gbDecoder: TextDecoder | null = null;
  try {
    utf8Decoder = new TextDecoder('utf-8', { fatal: true });
  } catch {
    utf8Decoder = null;
  }
  try {
    gbDecoder = new TextDecoder('gb18030', { fatal: true });
  } catch {
    gbDecoder = null;
  }
  if (!utf8Decoder) throw new Error('当前浏览器不支持 UTF-8 解码，无法导入账号文件。');

  const lines: string[] = [];
  let cursor = start;
  while (cursor < input.length) {
    let end = input.indexOf(10, cursor);
    if (end < 0) end = input.length;
    let lineEnd = end;
    if (lineEnd > cursor && input[lineEnd - 1] === 13) lineEnd -= 1;
    const slice = input.subarray(cursor, lineEnd);
    let decoded: string;
    try {
      decoded = utf8Decoder.decode(slice);
    } catch {
      if (!gbDecoder) {
        throw new Error('文件包含非 UTF-8 字节，且浏览器不支持 GB18030 解码。');
      }
      try {
        decoded = gbDecoder.decode(slice);
      } catch {
        throw new Error('账号文件包含无法识别的字节序列，请另存为 UTF-8 后重试。');
      }
    }
    if (decoded.includes('\u0000')) {
      throw new Error('账号文件包含 NUL 控制字符，已拒绝导入。');
    }
    lines.push(decoded.replace(/\r/g, ''));
    cursor = end + 1;
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (!lines.length || !lines[0]) {
    throw new Error('账号文件缺少首行班级口令。');
  }
  return new TextEncoder().encode(lines.join('\n') + '\n');
}

export function tryLoadCandidateAccounts(candidate: Uint8Array): {
  ok: boolean;
  status: number;
  count?: number;
  message: string;
} {
  const previous = readMemoryAccounts();
  try {
    writeMemoryAccounts(candidate);
    const reloaded = invokeNative<{ count: number }>('auth.reload', '', 'src/main_menu.cpp');
    if (reloaded.status !== 0) {
      writeMemoryAccounts(previous);
      const restored = invokeNative('auth.reload', '', 'src/main_menu.cpp');
      if (restored.status !== 0) {
        throw new Error('恢复原账号数据失败：' + String(restored.message ?? '未知错误'));
      }
      return { ok: false, status: reloaded.status, message: authCopy(reloaded.status) };
    }
    return {
      ok: true,
      status: 0,
      count: reloaded.count,
      message: authCopy(0)
    };
  } catch (err) {
    try {
      writeMemoryAccounts(previous);
      invokeNative('auth.reload', '', 'src/main_menu.cpp');
    } catch {
      // preserve original error
    }
    return {
      ok: false,
      status: 126,
      message: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function persistSnapshotToHandle(
  handle: FileSystemFileHandle,
  bytes: Uint8Array
): Promise<void> {
  const fsHandle = handle as FileSystemFileHandle & {
    queryPermission?: (desc: { mode: string }) => Promise<string>;
    requestPermission?: (desc: { mode: string }) => Promise<string>;
  };
  if (!fsHandle || typeof fsHandle.createWritable !== 'function') {
    throw new Error('当前文件句柄不支持写回');
  }
  if (typeof fsHandle.queryPermission === 'function') {
    let permission = await fsHandle.queryPermission({ mode: 'readwrite' });
    if (permission !== 'granted' && typeof fsHandle.requestPermission === 'function') {
      permission = await fsHandle.requestPermission({ mode: 'readwrite' });
    }
    if (permission !== 'granted') {
      throw new Error('未获得原文件的写入权限');
    }
  }
  const writable = await fsHandle.createWritable();
  try {
    await writable.write(bytes as unknown as BufferSource);
    await writable.close();
  } catch (err) {
    try {
      if (writable && typeof writable.abort === 'function') {
        await writable.abort();
      }
    } catch {
      // preserve original error
    }
    throw err;
  }
}
