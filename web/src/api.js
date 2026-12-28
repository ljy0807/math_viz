/* ---- api.js · structured native ABI, formatting and account byte normalization ---- */
let nativeCore = null;
let coreInfo = null;
const ACCOUNTS_PATH = '/data/accounts.txt';
const MAX_ACCOUNT_FILE_BYTES = 2 * 1024 * 1024;

function nativeInvoke(method, args = '') {
  if (!nativeCore) return { status: 126, message: '原生核心尚未就绪' };
  try {
    const text = nativeCore.ccall('mv_dispatch', 'string', ['string', 'string'], [method, String(args)]);
    return JSON.parse(text);
  } catch (error) {
    return { status: 126, message: '原生调用失败：' + (error && error.message ? error.message : String(error)) };
  }
}

function nativeFields(method, fields) {
  return nativeInvoke(method, fields.map(String).join('\t'));
}

async function initializeNative() {
  nativeCore = await createNativeCore({ print() {}, printErr() {} });
  coreInfo = nativeInvoke('info');
  if (coreInfo.status !== 0 || coreInfo.api !== PRODUCT.api || coreInfo.product !== PRODUCT.id) {
    throw new Error('原生 ABI 校验失败：' + JSON.stringify(coreInfo));
  }
  return coreInfo;
}

function formatNumber(value, digits = 8) {
  if (value === null || value === undefined || typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (Object.is(value, -0)) value = 0;
  if (value === 0) return '0';
  const magnitude = Math.abs(value);
  if (magnitude < 1e-4 || magnitude >= 1e9) {
    return value.toExponential(Math.max(2, digits - 1)).replace(/\.?0+e/, 'e').replace('e+', 'e');
  }
  let text = value.toPrecision(digits);
  if (text.includes('e')) return text.replace(/\.?0+e/, 'e').replace('e+', 'e');
  text = text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return text === '-0' ? '0' : text;
}

function formatRoot(re, im) {
  if (im === 0) return formatNumber(re, 9);
  const sign = im < 0 ? '−' : '+';
  return formatNumber(re, 8) + ' ' + sign + ' ' + formatNumber(Math.abs(im), 8) + 'i';
}

function formatComplex(re, im) {
  if (im === 0) return formatNumber(re, 9);
  return formatNumber(re, 8) + (im < 0 ? ' − ' : ' + ') + formatNumber(Math.abs(im), 8) + 'i';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function authCopy(status) {
  return ({
    0: '认证成功，星门已开启。',
    1: '账号数据文件不可用，请检查文件是否存在。',
    2: '账号文件格式无效：首行应为班级口令，之后每行为“用户名 密钥”。',
    3: '班级口令不正确，请重新核对。',
    4: '用户名不能为空、不能超过 32 个字符，也不能包含空白或控制字符。',
    5: '这个观测员代号已被占用，换一个试试。',
    6: '通行密钥需为恰好 12 位数字。',
    7: '本地账号已达 100 个上限，无法继续注册。',
    8: '账号文件写入失败，请检查原文件是否可写。',
    9: '用户名或密码不正确，请重新输入。'
  })[status] || '原生核心返回了未知状态。';
}

function cloneBytes(bytes) {
  return new Uint8Array(bytes);
}

function getMemoryAccounts() {
  return cloneBytes(nativeCore.FS.readFile(ACCOUNTS_PATH));
}

function writeMemoryAccounts(bytes) {
  nativeCore.FS.writeFile(ACCOUNTS_PATH, bytes);
}

/* Decode a legacy local account file line-by-line. UTF-8 is preferred; if a line is not valid
   UTF-8 it is decoded as GB18030. Mixed old files therefore migrate to one canonical encoding. */
function normalizeAccountBytes(input) {
  const raw = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (raw.length === 0) throw new Error('文件为空，没有可接入的账号数据。');
  if (raw.length > MAX_ACCOUNT_FILE_BYTES) throw new Error('账号文件超过 2 MB 上限，已保持原账号星图不变。');
  let start = 0;
  if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) start = 3;
  let utf8Decoder;
  let gbDecoder;
  try { utf8Decoder = new TextDecoder('utf-8', { fatal: true }); } catch (_) { utf8Decoder = null; }
  try { gbDecoder = new TextDecoder('gb18030', { fatal: true }); } catch (_) { gbDecoder = null; }
  if (!utf8Decoder) throw new Error('当前浏览器不支持 UTF-8 解码，无法导入账号文件。');
  const lines = [];
  let cursor = start;
  while (cursor < raw.length) {
    let end = raw.indexOf(10, cursor);
    if (end < 0) end = raw.length;
    let lineEnd = end;
    if (lineEnd > cursor && raw[lineEnd - 1] === 13) lineEnd -= 1;
    const slice = raw.subarray(cursor, lineEnd);
    let decoded;
    try { decoded = utf8Decoder.decode(slice); }
    catch (utf8Error) {
      if (!gbDecoder) throw new Error('文件包含非 UTF-8 字节，且浏览器不支持 GB18030 迁移。');
      try { decoded = gbDecoder.decode(slice); }
      catch (_) { throw new Error('账号文件包含无法识别的字节序列，请另存为 UTF-8 后重试。'); }
    }
    if (decoded.includes('\u0000')) throw new Error('账号文件包含 NUL 控制字符，已拒绝导入。');
    lines.push(decoded.replace(/\r/g, ''));
    cursor = end + 1;
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (!lines.length || !lines[0]) throw new Error('账号文件缺少首行班级口令。');
  return new TextEncoder().encode(lines.join('\n') + '\n');
}

/* Validate a candidate inside the real C++ parser. If invalid, the previous memory image and
   native account table are restored atomically from the caller's perspective. */
function tryLoadCandidate(candidateBytes) {
  const previousBytes = getMemoryAccounts();
  try {
    writeMemoryAccounts(candidateBytes);
    const reloaded = nativeInvoke('auth.reload');
    if (reloaded.status !== 0) {
      writeMemoryAccounts(previousBytes);
      const restored = nativeInvoke('auth.reload');
      if (restored.status !== 0) throw new Error('恢复原账号星图失败：' + (restored.message || '未知错误'));
      return { ok: false, status: reloaded.status, message: authCopy(reloaded.status) };
    }
    return { ok: true, response: reloaded };
  } catch (error) {
    try { writeMemoryAccounts(previousBytes); nativeInvoke('auth.reload'); } catch (_) { /* original error is more useful */ }
    return { ok: false, status: 126, message: error && error.message ? error.message : String(error) };
  }
}
