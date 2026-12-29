'use strict';
/**
 * Real file:// protocol end-to-end verifier + multi-viewport screenshot capture.
 * Opens e:\math\index.html directly over file:// (NO HTTP server).
 * Asserts 0 external requests, 0 console errors, 0 CORS errors, 0 page errors.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'index.html');
const FILE_URL = pathToFileURL(HTML_PATH).href;
const SHOT_DIR = process.env.MATH_VIZ_V2_SHOTS || path.join(ROOT, '.web-build', 'v2-shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const EXE =
  process.env.MATH_VIZ_BROWSER_EXE ||
  [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'
  ].find((p) => fs.existsSync(p));

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOT_DIR, name), fullPage: false });
  console.log('SHOT:', name);
}

async function run() {
  if (!EXE) throw new Error('No Chromium/Edge executable found.');
  const browser = await chromium.launch({
    headless: true,
    executablePath: EXE,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });

  const external = [];
  const errors = [];

  const watchPage = (page, prefix = '') => {
    page.on('pageerror', (err) => errors.push(`${prefix}pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`${prefix}console.error: ${msg.text()}`);
    });
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        external.push(`${prefix}${url}`);
      }
    });
  };

  // ---- Desktop 1440x900 full verification over file:// ----
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    acceptDownloads: true
  });
  const page = await context.newPage();
  watchPage(page);

  await page.goto(FILE_URL, { waitUntil: 'load' });
  await page.waitForSelector('#quickDemoEnter', { timeout: 20000 });
  await page.waitForTimeout(550);
  await shot(page, '01-auth-obsidian.png');

  // Capture Swiss Daylight Paper Auth screenshot as well
  await page.click('button[aria-label="切换主题"]');
  await page.waitForTimeout(450);
  await shot(page, '13-auth-paper.png');
  await page.click('button[aria-label="切换主题"]');
  await page.waitForTimeout(300);

  // Verify wrong password fails cleanly
  await page.fill('#loginUser', 'student01');
  await page.fill('#loginPass', '000000000000');
  await page.click('#authSubmit');
  await page.waitForSelector('[role="alert"]');
  const errTxt = await page.locator('[role="alert"]').textContent();
  assert.ok(errTxt && errTxt.includes('不正确'), 'wrong password error shown');

  // One-click quick demo entry -> Atlas
  await page.click('#quickDemoEnter');
  await page.waitForSelector('[data-lab="pi"]', { timeout: 10000 });
  await page.waitForTimeout(600);
  await shot(page, '02-atlas-obsidian.png');

  // Check all 11 lab cards exist
  const labCount = await page.locator('[data-lab]').count();
  assert.equal(labCount, 11, 'all 11 labs shown in atlas');

  // 03: Pi dual-track race + convergence chart + KaTeX
  await page.click('[data-lab="pi"]');
  await page.waitForSelector('#stageCanvas');
  await page.waitForTimeout(700);
  // Advance timeline to ~68% for dramatic action frame
  await page.locator('#timeline').evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(Math.floor(Number(el.max) * 0.68)));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(350);
  await shot(page, '03-pi-race-obsidian.png');
  // 03b: Pi 3D Gold Astrolabe + Helical Leibniz Plasma Ribbon
  await page.click('button:has-text("3D 星穹")');
  await page.waitForTimeout(950);
  await shot(page, '03b-pi-3d.png');
  await page.click('button:has-text("2D 剖析")');
  await page.waitForTimeout(300);

  // LIVE REACTIVITY 1: pi sides live input (NO Run click!) — 2*12*sin(pi/24) = 3.132628613
  await page.fill('input[aria-label="割圆边数 n"]', '12');
  await page.waitForTimeout(180);
  const pi12Val = (await page.locator('#primaryValue').textContent()) || '';
  assert.ok(pi12Val.startsWith('3.1326'), `live pi n=12 failed, got: ${pi12Val}`);
  await page.fill('input[aria-label="割圆边数 n"]', '96');
  await page.waitForTimeout(150);

  // Test Canvas wheel zoom + reset button
  const canvasBox = await page.locator('#stageCanvas').boundingBox();
  assert.ok(canvasBox, 'stage canvas box exists');
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.45, canvasBox.y + canvasBox.height * 0.45);
  await page.mouse.wheel(0, -240);
  await page.waitForSelector('button:has-text("复位")', { timeout: 5000 });
  await page.click('button:has-text("复位")');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('button:has-text("复位")').count(), 0, 'zoom reset cleared button');

  // Test 4-way sync: clicking a step log row updates timeline & primaryValue
  const stepRows = page.locator('table tbody tr');
  const rowCount = await stepRows.count();
  assert.ok(rowCount >= 4, `pi step log has rows: ${rowCount}`);
  await stepRows.nth(0).click();
  await page.waitForTimeout(120);
  const valRow0 = await page.locator('#primaryValue').textContent();
  await stepRows.nth(rowCount - 1).click();
  await page.waitForTimeout(120);
  const valRowLast = await page.locator('#primaryValue').textContent();
  assert.notEqual(valRow0, valRowLast, 'clicking step log rows jumps 4-way synced frame');
  const tlVal = await page.locator('#timeline').inputValue();
  const tlMax = await page.locator('#timeline').getAttribute('max');
  assert.equal(tlVal, tlMax, 'clicking last step row moves timeline to end');

  // Test PNG / CSV / JSON exports over file://
  await page.click('#exportMenuBtn');
  const pngDlPromise = page.waitForEvent('download');
  await page.click('button:has-text("导出高清 PNG")');
  const pngDl = await pngDlPromise;
  const pngBytes = fs.readFileSync(await pngDl.path());
  assert.ok(pngBytes.length > 5000 && pngBytes[0] === 0x89 && pngBytes[1] === 0x50, 'valid PNG export');

  await page.click('#exportMenuBtn');
  const csvDlPromise = page.waitForEvent('download');
  await page.click('button:has-text("导出步骤 CSV")');
  const csvDl = await csvDlPromise;
  const csvText = fs.readFileSync(await csvDl.path(), 'utf8');
  assert.ok(csvText.split('\n').length >= 4, 'valid CSV export');

  await page.click('#exportMenuBtn');
  const jsonDlPromise = page.waitForEvent('download');
  await page.click('button:has-text("导出原始 JSON")');
  const jsonDl = await jsonDlPromise;
  const jsonText = fs.readFileSync(await jsonDl.path(), 'utf8');
  assert.ok(jsonText.startsWith('{') || jsonText.startsWith('['), 'valid JSON export');
  console.log('PASS: canvas zoom/reset, step-row 4-way sync, PNG/CSV/JSON exports');

  // Test WASM Telemetry Inspector dialog
  await page.click('#openInspector');
  await page.waitForSelector('text=WASM 原生算力与证据链');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 04: Integral 3-method race in Swiss Daylight Paper theme + LIVE REACTIVITY 2
  await page.selectOption('select[aria-label="切换实验"]', 'integral');
  await page.waitForTimeout(450);
  const intBefore = (await page.locator('#primaryValue').textContent()) || '';
  await page.fill('#input-int-b', '1');
  await page.waitForTimeout(180);
  const intAfter = (await page.locator('#primaryValue').textContent()) || '';
  assert.notEqual(intBefore, intAfter, `live integral bound b=1 did not update: ${intBefore} -> ${intAfter}`);
  // Restore sin(x) [0, pi] preset cleanly for the paper race screenshot
  await page.click('text=sin(x) [0, π] 竞速');
  await page.waitForTimeout(400);
  await page.click('#themeToggle');
  await page.waitForTimeout(350);
  await page.locator('#timeline').evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(Math.floor(Number(el.max) * 0.7)));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  await shot(page, '04-integral-race-paper.png');

  // Switch back to obsidian, capture 3D Crystal Riemann Prisms!
  await page.click('#themeToggle');
  await page.waitForTimeout(300);
  await page.click('button:has-text("3D 星穹")');
  await page.waitForTimeout(950);
  await shot(page, '04b-integral-3d-prisms.png');

  // 05: Linear 3x3 real 3D Fresnel glass planes (Three.js) + LIVE REACTIVITY 3
  await page.selectOption('select[aria-label="切换实验"]', 'linear');
  await page.waitForTimeout(900);
  const linBefore = (await page.locator('#primaryValue').textContent()) || '';
  await page.fill('[data-cell="linB-0"]', '12');
  await page.waitForTimeout(300);
  const linAfter = (await page.locator('#primaryValue').textContent()) || '';
  assert.notEqual(linBefore, linAfter, `live linear 3x3 edit failed: ${linBefore} -> ${linAfter}`);
  await page.fill('[data-cell="linB-0"]', '8');
  await page.waitForTimeout(550);
  await shot(page, '05-linear-3d-obsidian.png');

  // Test Derivative V-shaped error curve
  await page.selectOption('select[aria-label="切换实验"]', 'derivative');
  await page.waitForTimeout(500);
  const derVal = await page.locator('#primaryValue').textContent();
  assert.ok(derVal && derVal !== '输入被拒绝', 'derivative computed');
  await shot(page, '09-derivative-obsidian.png');

  // Quadratic dual view + LIVE REACTIVITY 4 (partial typing guard + live complex roots!)
  await page.selectOption('select[aria-label="切换实验"]', 'quadratic');
  await page.waitForTimeout(400);
  await page.fill('#input-quad-b', '-');
  await page.waitForTimeout(150);
  const quadPartial = (await page.locator('#primaryValue').textContent()) || '';
  assert.ok(!quadPartial.includes('被拒绝'), `partial '-' input should hold last valid model, got: ${quadPartial}`);
  await page.fill('#input-quad-b', '-2');
  await page.fill('#input-quad-c', '5');
  await page.waitForTimeout(200);
  const quadComplex = (await page.locator('#primaryValue').textContent()) || '';
  assert.ok(quadComplex.includes('2i'), `live quadratic complex roots failed, got: ${quadComplex}`);
  await shot(page, '10-quadratic-dual-obsidian.png');
  // 10b: Quadratic 3D Complex Helical Spires!
  await page.click('button:has-text("3D 星穹")');
  await page.waitForTimeout(950);
  await shot(page, '10b-quadratic-3d-complex.png');

  // 12: Base conversion optical radix circuit
  await page.selectOption('select[aria-label="切换实验"]', 'base');
  await page.waitForTimeout(500);
  await shot(page, '12-base-circuit-obsidian.png');
  // 12b: Base 3D Optical Photonic Dispersion Prism!
  await page.click('button:has-text("3D 星穹")');
  await page.waitForTimeout(950);
  await shot(page, '12b-base-3d-prism.png');
  await page.click('button:has-text("2D 剖析")');
  await page.waitForTimeout(250);

  // 06: High precision 3D Infinite Digit Galaxy (52-digit preset!) + LIVE REACTIVITY 5
  await page.selectOption('select[aria-label="切换实验"]', 'high');
  await page.waitForTimeout(600);
  await page.click('text=26 位平方 − 1');
  await page.waitForTimeout(950);
  await shot(page, '06-high-stack-obsidian.png');
  await page.fill('#input-high-expr', '99999999999999999999+1');
  await page.waitForTimeout(250);
  const hpLive = (await page.locator('#primaryValue').textContent()) || '';
  assert.equal(hpLive.trim(), '100000000000000000000', `live high-precision failed: ${hpLive}`);
  console.log('PASS: ALL 5 live-input reactivity assertions (pi, integral, linear3d, quadratic+partial, high3d)');

  // 14: e Factorial Supernova 3D HDR bloom + live order change (10 -> 20)
  await page.selectOption('select[aria-label="切换实验"]', 'e');
  await page.waitForTimeout(700);
  await page.fill('input[aria-label="展开阶数 n"]', '10');
  await page.waitForTimeout(250);
  const e10Val = (await page.locator('#primaryValue').textContent()) || '';
  assert.ok(e10Val.startsWith('2.7182818'), `live e3d n=10 failed: ${e10Val}`);
  await page.fill('input[aria-label="展开阶数 n"]', '20');
  await page.waitForTimeout(400);
  const e20Val = (await page.locator('#primaryValue').textContent()) || '';
  assert.ok(e20Val.startsWith('2.718281828'), `live e3d n=20 failed: ${e20Val}`);
  await shot(page, '14-e-supernova-3d.png');

  // 15: Extremum volumetric golden light-pillar beam
  await page.selectOption('select[aria-label="切换实验"]', 'extremum');
  await page.waitForTimeout(450);
  await page.click('text=(x−1)⁴ 最大 [-10, 13]');
  await page.waitForTimeout(450);
  await shot(page, '15-extremum-beam.png');
  // 15b: Extremum 3D Valley Ribbon + Volumetric God-Ray Pillar!
  await page.click('button:has-text("3D 星穹")');
  await page.waitForTimeout(950);
  await shot(page, '15b-extremum-3d-godray.png');
  await page.click('button:has-text("2D 剖析")');
  await page.waitForTimeout(250);

  // 16: Matrix 2x2 cosmic emerald warped lattice
  await page.selectOption('select[aria-label="切换实验"]', 'matrix');
  await page.waitForTimeout(450);
  await page.click('text=2D 线性变换基准');
  await page.waitForTimeout(750);
  await shot(page, '16-matrix-2d-warp.png');

  // Verify root
  await page.selectOption('select[aria-label="切换实验"]', 'root');
  await page.waitForTimeout(350);
  const rootVal = await page.locator('#primaryValue').textContent();
  assert.ok(rootVal && !rootVal.includes('被拒绝'), `lab root valid output: ${rootVal}`);

  // Verify 07: Zen Presentation Mode on Pi race
  await page.selectOption('select[aria-label="切换实验"]', 'pi');
  await page.waitForTimeout(450);
  await page.click('#zenToggle');
  await page.waitForTimeout(350);
  await shot(page, '07-zen-presentation.png');

  // Exit zen
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Verify Matrix 3D cube transform preset
  await page.selectOption('select[aria-label="切换实验"]', 'matrix');
  await page.waitForTimeout(350);
  await page.click('text=3D 立方体剪切幂');
  await page.waitForTimeout(800);
  await shot(page, '11-matrix-3d-obsidian.png');

  // Verify error rejection guard (tan pole in integral)
  await page.selectOption('select[aria-label="切换实验"]', 'integral');
  await page.waitForTimeout(250);
  await page.click('text=tan 极点拒绝边界');
  await page.waitForTimeout(250);
  const rejText = await page.locator('#primaryValue').textContent();
  assert.ok(rejText && rejText.includes('被拒绝'), 'tan pole properly rejected');

  await context.close();

  // ---- Account integrity over file://: GBK/CRLF fallback import, readonly export, guarded reset ----
  const gbkCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true
  });
  await gbkCtx.addInitScript('window.showOpenFilePicker = undefined;');
  const gPage = await gbkCtx.newPage();
  watchPage(gPage, 'gbk:');
  await gPage.goto(FILE_URL, { waitUntil: 'load' });
  await gPage.waitForSelector('#importAccounts', { timeout: 20000 });

  // Invalid candidate must fail & preserve demo account
  let [chooser] = await Promise.all([gPage.waitForEvent('filechooser'), gPage.click('#importAccounts')]);
  await chooser.setFiles({ name: 'broken.txt', mimeType: 'text/plain', buffer: Buffer.from('ONLYKEY\nmissing-password\n') });
  await gPage.waitForSelector('[role="alert"]');
  assert.ok((await gPage.locator('[role="alert"]').textContent()).includes('接入失败'), 'invalid file rejected');
  assert.ok((await gPage.locator('#accountSourceLabel').textContent()).includes('内置演示'), 'demo source preserved');

  // Real GBK/CRLF fixture import -> normalized UTF-8/LF export
  const fixture = path.join(ROOT, 'tests', 'fixtures', 'accounts-gbk.txt');
  const expectedNormalized = Buffer.from('4d415448323032360ae5ada6e7949fe794b2203132333435363738393031320a', 'hex');
  [chooser] = await Promise.all([gPage.waitForEvent('filechooser'), gPage.click('#importAccounts')]);
  await chooser.setFiles(fixture);
  await gPage.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('accounts-gbk.txt'));
  assert.ok((await gPage.locator('#accountSourceLabel').textContent()).includes('只读接入'));

  let dlPromise = gPage.waitForEvent('download');
  await gPage.click('#exportAccounts');
  let dl = await dlPromise;
  let exported = fs.readFileSync(await dl.path());
  assert.deepEqual(exported, expectedNormalized, 'GBK/CRLF normalized to canonical UTF-8/LF');

  // Login with migrated GBK Chinese username
  await gPage.fill('#loginUser', '学生甲');
  await gPage.fill('#loginPass', '123456789012');
  await gPage.click('#authSubmit');
  await gPage.waitForSelector('[data-lab="pi"]', { timeout: 10000 });
  await gPage.click('button:has-text("切换账号")').catch(async () => {
    await gPage.goto(FILE_URL, { waitUntil: 'load' });
    await gPage.waitForSelector('#importAccounts', { timeout: 20000 });
    const [c2] = await Promise.all([gPage.waitForEvent('filechooser'), gPage.click('#importAccounts')]);
    await c2.setFiles(fixture);
    await gPage.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('accounts-gbk.txt'));
  });

  // Register in readonly mode -> dirty -> guarded reset confirm cancel -> export -> direct reset
  await gPage.waitForSelector('#registerTab', { timeout: 10000 });
  await gPage.click('#registerTab');
  await gPage.fill('#regClass', 'MATH2026');
  await gPage.fill('#regName', 'localuser');
  await gPage.fill('#regPass', '123456789012');
  await gPage.click('#authSubmit');
  await gPage.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('未保存'));
  assert.ok((await gPage.locator('#accountSourceLabel').textContent()).includes('只读接入'));
  await gPage.click('#resetAccounts');
  await gPage.waitForSelector('text=确认放弃未备份更改');
  await gPage.click('button:has-text("继续保留")');
  await gPage.waitForTimeout(150);
  assert.ok((await gPage.locator('#accountSourceLabel').textContent()).includes('accounts-gbk.txt'), 'cancel reset keeps file');
  dlPromise = gPage.waitForEvent('download');
  await gPage.click('#exportAccounts');
  dl = await dlPromise;
  exported = fs.readFileSync(await dl.path());
  assert.ok(exported.toString('utf8').includes('localuser 123456789012\n'), 'backup contains new user');
  await gPage.click('#resetAccounts');
  await gPage.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('内置演示'));
  console.log('PASS: file:// GBK/CRLF import, UTF-8 export, readonly register, guarded reset');
  await gbkCtx.close();

  // ---- Account integrity over file://: File System Access mock writeback success & fail-closed readonly downgrade ----
  const WRITE_MOCK = `window.__written = null; window.__writeMode = 'success'; window.showOpenFilePicker = async () => [{ name: 'team-accounts.txt', getFile: async () => new File(['MATH2026\\r\\nstudent01 202620262026\\r\\n'], 'team-accounts.txt', { type: 'text/plain' }), queryPermission: async () => 'granted', requestPermission: async () => 'granted', createWritable: async () => { if (window.__writeMode === 'fail') throw new Error('disk protected'); let buffer = null; return { write: async data => { buffer = new Uint8Array(data); }, close: async () => { window.__written = Array.from(buffer); }, abort: async () => {} }; } }];`;

  const wbCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await wbCtx.addInitScript(WRITE_MOCK);
  const wPage = await wbCtx.newPage();
  watchPage(wPage, 'wb:');
  await wPage.goto(FILE_URL, { waitUntil: 'load' });
  await wPage.waitForSelector('#importAccounts', { timeout: 20000 });
  await wPage.click('#importAccounts');
  await wPage.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('自动写回'));
  await wPage.click('#registerTab');
  await wPage.fill('#regClass', 'MATH2026');
  await wPage.fill('#regName', 'alice');
  await wPage.fill('#regPass', '123456789012');
  await wPage.click('#authSubmit');
  await wPage.waitForFunction(() => {
    const s = document.querySelector('[role="status"]');
    return s && s.textContent.includes('已安全写回');
  });
  const written = Buffer.from(await wPage.evaluate(() => window.__written));
  assert.equal(written.toString('utf8'), 'MATH2026\nstudent01 202620262026\nalice 123456789012\n');
  assert.ok(!written.includes(13), 'no CRLF left in canonical writeback');
  await wPage.fill('#loginPass', '123456789012');
  await wPage.click('#authSubmit');
  await wPage.waitForSelector('[data-lab="pi"]', { timeout: 10000 });
  await wbCtx.close();

  const wfCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await wfCtx.addInitScript(WRITE_MOCK);
  const fPage = await wfCtx.newPage();
  watchPage(fPage, 'wf:');
  await fPage.goto(FILE_URL, { waitUntil: 'load' });
  await fPage.waitForSelector('#importAccounts', { timeout: 20000 });
  await fPage.click('#importAccounts');
  await fPage.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('自动写回'));
  await fPage.evaluate(() => { window.__writeMode = 'fail'; });
  await fPage.click('#registerTab');
  await fPage.fill('#regClass', 'MATH2026');
  await fPage.fill('#regName', 'bob');
  await fPage.fill('#regPass', '123456789012');
  await fPage.click('#authSubmit');
  await fPage.waitForSelector('[role="alert"]');
  const failMsg = await fPage.locator('[role="alert"]').textContent();
  assert.ok(failMsg.includes('写回原文件失败') && failMsg.includes('disk protected') && failMsg.includes('只读'), `unexpected fail msg: ${failMsg}`);
  assert.ok((await fPage.locator('#accountSourceLabel').textContent()).includes('只读接入'));
  assert.equal(await fPage.evaluate(() => window.__written), null);
  const wfDlP = fPage.waitForEvent('download');
  await fPage.click('#exportAccounts');
  const wfDl = await wfDlP;
  assert.ok(fs.readFileSync(await wfDl.path(), 'utf8').includes('bob 123456789012\n'));
  console.log('PASS: file:// writeback success + fail-closed readonly downgrade + backup recovery');
  await wfCtx.close();

  // ---- Mobile 390x844 check over file:// ----
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const mPage = await mobileCtx.newPage();
  watchPage(mPage, 'mobile:');
  await mPage.goto(FILE_URL, { waitUntil: 'load' });
  await mPage.waitForSelector('#quickDemoEnter', { timeout: 20000 });
  const mAuthOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mAuthOverflow <= 1, `mobile auth horizontal overflow: ${mAuthOverflow}`);
  await mPage.click('#quickDemoEnter');
  await mPage.waitForSelector('[data-lab="pi"]');
  await mPage.click('[data-lab="pi"]');
  await mPage.waitForTimeout(700);
  const mLabOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mLabOverflow <= 1, `mobile lab horizontal overflow: ${mLabOverflow}`);
  await shot(mPage, '08-mobile-390.png');
  await mobileCtx.close();

  await browser.close();

  assert.deepEqual(external, [], `Unexpected external requests: ${external.join(', ')}`);
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(' | ')}`);
  console.log('verify_singlefile.cjs: ALL file:// checks PASSED (0 external, 0 errors)');
}

run().catch((err) => {
  console.error('VERIFY FAILED:', err);
  process.exit(1);
});
