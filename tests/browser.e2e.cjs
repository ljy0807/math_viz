'use strict';
/*
 * Real-browser acceptance suite for the flagship observatory.
 * Prerequisites: `python scripts/build_web.py` and `npm install playwright-core` (dev-only).
 * Run: NODE_PATH=<node_modules> node tests/browser.e2e.cjs
 * Optional: MATH_VIZ_BROWSER_EXE=<msedge/chrome path>, MATH_VIZ_SCREENSHOT_DIR=<dir>.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let chromium;
try { ({ chromium } = require('playwright-core')); } catch (_) { console.error('playwright-core is required for browser.e2e.cjs (npm install playwright-core).'); process.exit(2); }
const ROOT = path.resolve(__dirname, '..'); const HTML = fs.readFileSync(path.join(ROOT, 'index.html')); const BUILD = JSON.parse(fs.readFileSync(path.join(ROOT, '.web-build', 'generated', 'build-info.json'), 'utf8'));
const SHOTS = process.env.MATH_VIZ_SCREENSHOT_DIR || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const EXE = process.env.MATH_VIZ_BROWSER_EXE || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
let server, browser, passed = 0, failed = 0; const failures = [];
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }
function watch(page, errors) { page.on('pageerror', error => errors.push('pageerror: ' + String(error.stack || error.message).split('\n').slice(0, 4).join(' | ').slice(0, 900))); page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text().slice(0, 400)); }); }
async function openApp(options = {}, initScript = '') {
  const context = await browser.newContext({ viewport: options.viewport || { width: 1440, height: 960 }, reducedMotion: options.reducedMotion || 'no-preference', hasTouch: !!options.mobile, isMobile: !!options.mobile, deviceScaleFactor: 1 });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage(); const errors = []; watch(page, errors);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: 'load' });
  await page.waitForSelector('#bootCurtain.is-done', { timeout: 20000, state: 'attached' }); await page.waitForSelector('#authView:not([hidden])');
  return { context, page, errors };
}
async function loginDemo(page) { await page.locator('#fillDemo').click(); await page.locator('#authSubmit').click(); await page.waitForSelector('#menuView:not([hidden])'); }
async function enterLab(page, id) { const menuVisible = await page.locator('#menuView').isVisible(); await page.locator(menuVisible ? `#sectorGrid [data-lab="${id}"]` : `#railNav [data-lab="${id}"]`).click(); await page.waitForSelector('#labView:not([hidden])'); await page.waitForTimeout(80); }
async function finalFrame(page) { if (await page.locator('#timeline').isDisabled()) return; await page.locator('#timeline').evaluate(element => { element.value = element.max; element.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(100); }
async function submitLab(page) { await page.locator('#runButton').click(); await page.waitForTimeout(140); }
async function fillId(page, id, value) { const field = page.locator('#' + id); await field.fill(String(value)); }
function assertNoErrors(page, errors, label) { assert.deepEqual(errors, [], `${label}: browser errors`); }
async function test(name, fn) { try { await fn(); passed++; console.log('PASS', name); } catch (error) { failed++; failures.push(name); console.error('FAIL', name, '\n ', String(error.message || error).split('\n').slice(0, 8).join('\n  ')); } }

(async () => {
  if (!EXE) throw new Error('No Chromium browser executable found; set MATH_VIZ_BROWSER_EXE.');
  server = http.createServer((request, response) => { const pathname = new URL(request.url, 'http://localhost').pathname; if (pathname === '/' || pathname === '/index.html') { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(HTML); } else { response.writeHead(404); response.end(); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  browser = await chromium.launch({ headless: true, executablePath: EXE, args: ['--no-sandbox'] });

  await test('offline single file: native boot, source fingerprint, auth tabs and password reveal', async () => {
    const { context, page, errors } = await openApp();
    try {
      await page.waitForTimeout(950); await shot(page, 'auth-desktop');
      assert.equal(await page.title(), '数学谐振实验室 · math_viz');
      const meta = await page.locator('meta[name="math-viz-source"]').getAttribute('content'); assert.equal(meta, BUILD.sourceHash);
      assert.equal(await page.locator('.boot-curtain').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
      assert.equal(await page.locator('#menuView').isVisible(), false); assert.equal(await page.locator('#labView').isVisible(), false);
      const external = await page.locator('script[src], link[href^="http"], img[src^="http"]').count(); assert.equal(external, 0);
      await page.locator('#loginTab').focus(); await page.keyboard.press('ArrowRight'); assert.equal(await page.locator('#registerTab').getAttribute('aria-selected'), 'true'); assert.equal(await page.locator('#loginFields').isVisible(), false); assert.ok((await page.locator('#authSubmitText').textContent()).includes('注册'));
      await page.keyboard.press('ArrowLeft'); assert.equal(await page.locator('#loginTab').getAttribute('aria-selected'), 'true'); assert.equal(await page.locator('#loginFields').isVisible(), true);
      await page.locator('#loginPass').fill('123456789012'); await page.locator('#togglePassword').click(); assert.equal(await page.locator('#loginPass').getAttribute('type'), 'text'); assert.equal(await page.locator('#togglePassword').getAttribute('aria-pressed'), 'true'); await page.locator('#togglePassword').click(); assert.equal(await page.locator('#loginPass').getAttribute('type'), 'password');
      await page.locator('#loginUser').fill(''); await page.locator('#authSubmit').click(); await page.waitForSelector('#authMessage.is-error'); assert.ok((await page.locator('#authMessage').textContent()).includes('观测员代号'));
      assert.equal(await page.locator('#authView').isVisible(), true); assertNoErrors(page, errors, 'auth');
    } finally { await context.close(); }
  });

  await test('authentication and error recovery: wrong password, blank fields, valid demo login, logout', async () => {
    const { context, page, errors } = await openApp();
    try {
      await page.locator('#fillDemo').click(); assert.equal(await page.locator('#loginUser').inputValue(), 'student01');
      await page.locator('#loginPass').fill('000000000000'); await page.locator('#authSubmit').click(); await page.waitForSelector('#authMessage.is-error'); assert.ok((await page.locator('#authMessage').textContent()).includes('不正确')); assert.equal(await page.locator('#loginUser').inputValue(), 'student01'); assert.equal(await page.locator('#menuView').isVisible(), false);
      await page.locator('#authSubmit').click(); await page.waitForSelector('#authMessage.is-error'); assert.ok((await page.locator('#authMessage').textContent()).includes('通行密钥'));
      await loginDemo(page); await page.waitForTimeout(500);
      assert.equal(await page.locator('#menuUser').textContent(), 'student01'); assert.equal(await page.locator('#sectorGrid .sector-card').count(), 4); assert.equal(await page.locator('#sectorGrid .lab-chip').count(), 11); assert.ok((await page.locator('#menuSourceBadge').textContent()).includes(BUILD.sourceHash.slice(0, 10)));
      await shot(page, 'menu-desktop');
      await page.locator('#logoutFromMenu').click(); await page.waitForSelector('#authView:not([hidden])'); assert.equal(await page.locator('#loginUser').inputValue(), ''); assert.equal(await page.locator('#loginPass').inputValue(), ''); assertNoErrors(page, errors, 'login');
    } finally { await context.close(); }
  });

  await test('desktop observatory: animation transport, native evidence dialog, Escape layering and responsive fit', async () => {
    const { context, page, errors } = await openApp();
    try {
      await loginDemo(page); await enterLab(page, 'pi');
      assert.equal(await page.locator('#ctl-piMethod').inputValue(), 'circle'); assert.ok((await page.locator('#controls').textContent()).includes('割圆术'));
      await page.waitForFunction(() => !document.querySelector('#primaryValue').textContent.includes('正在演算'));
      const valueAtStart = await page.locator('#primaryValue').textContent(); const frameAtStart = await page.locator('#frameCounter').textContent();
      await page.waitForTimeout(650); assert.notEqual(await page.locator('#frameCounter').textContent(), frameAtStart, 'animation advances real native frames');
      await page.locator('#togglePlay').click(); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'false'); const pausedFrame = await page.locator('#frameCounter').textContent(); await page.waitForTimeout(450); assert.equal(await page.locator('#frameCounter').textContent(), pausedFrame);
      await page.locator('#nextFrame').click(); assert.notEqual(await page.locator('#frameCounter').textContent(), pausedFrame); await page.locator('#prevFrame').click(); assert.equal(await page.locator('#frameCounter').textContent(), pausedFrame);
      await page.locator('#speedToggle').click(); assert.equal(await page.locator('#speedToggle').textContent(), '2×'); await page.locator('#speedToggle').click(); assert.equal(await page.locator('#speedToggle').textContent(), '4×'); await page.locator('#speedToggle').click(); assert.equal(await page.locator('#speedToggle').textContent(), '0.5×'); await page.locator('#speedToggle').click(); assert.equal(await page.locator('#speedToggle').textContent(), '1×');
      await finalFrame(page); assert.equal(await page.locator('#primaryValue').textContent(), '3.14145247'); assert.notEqual(valueAtStart, '');
      await page.locator('#openInspector').click(); await page.waitForSelector('#inspectorDialog[open]'); assert.ok((await page.locator('#evidenceRequest').textContent()).includes('pi.inscribed')); const response = JSON.parse(await page.locator('#evidenceResponse').textContent()); assert.equal(response.status, 0); assert.equal(typeof response.value, 'number'); assert.equal(await page.locator('#factSourceHash').textContent(), BUILD.sourceHash); await shot(page, 'inspector-desktop');
      await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#inspectorDialog').open); assert.equal(await page.locator('#labView').isVisible(), true, 'Escape closes dialog first');
      await page.locator('#railNav [data-lab="integral"]').last().click(); assert.equal(await page.locator('#stageTitle').textContent(), '定积分 · 光之切片'); assert.equal(await page.locator('#envSourcePath').textContent(), 'src/def_int.cpp');
      await page.locator('#stageCanvas').focus(); await page.locator('#stageCanvas').press('ArrowLeft'); const count = await page.locator('#frameCounter').textContent(); assert.ok(/01 \//.test(count), 'ArrowLeft rewinds while canvas focused'); await page.locator('#stageCanvas').press(' '); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'true'); await page.locator('#stageCanvas').press(' '); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'false');
      await page.keyboard.press('Escape'); await page.waitForSelector('#menuView:not([hidden])'); assert.equal(await page.locator('#labView').isVisible(), false);
      assertNoErrors(page, errors, 'transport');
    } finally { await context.close(); }
  });

  await test('local file fallback: invalid candidate preserves old map; GBK/CRLF import, login, export, readonly registration and guarded reset', async () => {
    const { context, page, errors } = await openApp({}, 'window.showOpenFilePicker = undefined;');
    try {
      let [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#importAccounts').click()]);
      await chooser.setFiles({ name: 'broken.txt', mimeType: 'text/plain', buffer: Buffer.from('ONLYKEY\nmissing-password\n') }); await page.waitForSelector('#authMessage.is-error'); assert.ok((await page.locator('#authMessage').textContent()).includes('接入失败')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('内置演示'));
      await loginDemo(page); assert.equal(await page.locator('#menuUser').textContent(), 'student01', 'invalid import preserved original native table'); await page.locator('#logoutFromMenu').click(); await page.waitForSelector('#authView:not([hidden])');
      const fixture = path.join(__dirname, 'fixtures', 'accounts-gbk.txt'); const normalized = Buffer.from('4d415448323032360ae5ada6e7949fe794b2203132333435363738393031320a', 'hex');
      [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#importAccounts').click()]); await chooser.setFiles(fixture); await page.waitForFunction(() => document.querySelector('#authMessage').classList.contains('is-success')); assert.ok((await page.locator('#authMessage').textContent()).includes('只读接入')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('accounts-gbk.txt')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('只读'));
      let downloadPromise = page.waitForEvent('download'); await page.locator('#exportAccounts').click(); let download = await downloadPromise; let exported = fs.readFileSync(await download.path()); assert.deepEqual(exported, normalized, 'GBK/CRLF migrated to canonical UTF-8/LF without losing old row'); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('已导出备份'));
      await page.locator('#loginUser').fill('学生甲'); await page.locator('#loginPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForSelector('#menuView:not([hidden])'); assert.equal(await page.locator('#menuUser').textContent(), '学生甲'); await page.locator('#logoutFromMenu').click(); await page.waitForSelector('#authView:not([hidden])');
      await page.locator('#registerTab').click(); await page.locator('#regClass').fill('MATH2026'); await page.locator('#regName').fill('localuser'); await page.locator('#regPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForFunction(() => document.querySelector('#authMessage').classList.contains('is-notice')); let notice = await page.locator('#authMessage').textContent(); assert.ok(notice.includes('只读')); assert.equal(await page.locator('#loginFields').isVisible(), true); assert.equal(await page.locator('#loginUser').inputValue(), 'localuser'); assert.equal(await page.locator('#loginPass').inputValue(), ''); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('有未保存更改'));
      await page.locator('#loginPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForSelector('#menuView:not([hidden])'); assert.equal(await page.locator('#menuUser').textContent(), 'localuser'); await page.locator('#logoutFromMenu').click(); await page.waitForSelector('#authView:not([hidden])');
      await page.locator('#resetAccounts').click(); await page.waitForSelector('#confirmDialog[open]'); await shot(page, 'confirm-desktop'); await page.locator('#confirmCancel').click(); await page.waitForFunction(() => !document.querySelector('#confirmDialog').open); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('只读接入'));
      downloadPromise = page.waitForEvent('download'); await page.locator('#exportAccounts').click(); download = await downloadPromise; exported = fs.readFileSync(await download.path()); assert.ok(exported.toString('utf8').includes('localuser 123456789012\n')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('已导出备份'));
      await page.locator('#resetAccounts').click(); await page.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('内置演示')); assert.equal(await page.locator('#confirmDialog').evaluate(el => el.open), false, 'exported changes reset directly');
      assert.equal(await page.locator('#loginUser').inputValue(), ''); await page.locator('#loginUser').fill('学生甲'); await page.locator('#loginPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForSelector('#authMessage.is-error'); assert.equal(await page.locator('#menuView').isVisible(), false, 'old imported user is gone after reset');
      await page.locator('#fillDemo').click(); await page.locator('#authSubmit').click(); await page.waitForSelector('#menuView:not([hidden])'); assert.equal(await page.locator('#menuUser').textContent(), 'student01');
      assertNoErrors(page, errors, 'fallback import');
    } finally { await context.close(); }
  });

  const WRITE_MOCK = `window.__written = null; window.__writeMode = 'success'; window.showOpenFilePicker = async () => [{ name: 'team-accounts.txt', getFile: async () => new File(['MATH2026\\r\\nstudent01 202620262026\\r\\n'], 'team-accounts.txt', { type: 'text/plain' }), queryPermission: async () => 'granted', requestPermission: async () => 'granted', createWritable: async () => { if (window.__writeMode === 'fail') throw new Error('disk protected'); let buffer = null; return { write: async data => { buffer = new Uint8Array(data); }, close: async () => { window.__written = Array.from(buffer); }, abort: async () => {} }; } }];`;
  await test('writeback queue: File System Access mock receives canonical bytes with new account; login remains native', async () => {
    const { context, page, errors } = await openApp({}, WRITE_MOCK);
    try {
      await page.locator('#importAccounts').click(); await page.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('自动写回')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('team-accounts.txt'));
      await page.locator('#registerTab').click(); await page.locator('#regClass').fill('MATH2026'); await page.locator('#regName').fill('alice'); await page.locator('#regPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForFunction(() => document.querySelector('#authMessage').classList.contains('is-success')); assert.ok((await page.locator('#authMessage').textContent()).includes('已安全写回'));
      const written = Buffer.from(await page.evaluate(() => window.__written)); assert.equal(written.toString('utf8'), 'MATH2026\nstudent01 202620262026\nalice 123456789012\n'); assert.ok(!written.includes(13)); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('自动写回'));
      await page.locator('#loginPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForSelector('#menuView:not([hidden])'); assert.equal(await page.locator('#menuUser').textContent(), 'alice'); assertNoErrors(page, errors, 'writeback');
    } finally { await context.close(); }
  });

  await test('writeback failure is visible and fails closed: memory account survives, source downgraded to readonly, export recovers backup', async () => {
    const { context, page, errors } = await openApp({}, WRITE_MOCK);
    try {
      await page.locator('#importAccounts').click(); await page.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('自动写回')); await page.evaluate(() => { window.__writeMode = 'fail'; });
      await page.locator('#registerTab').click(); await page.locator('#regClass').fill('MATH2026'); await page.locator('#regName').fill('bob'); await page.locator('#regPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForSelector('#authMessage.is-error'); const message = await page.locator('#authMessage').textContent(); assert.ok(message.includes('写回原文件失败')); assert.ok(message.includes('disk protected')); assert.ok(message.includes('只读')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('只读接入')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('有未保存更改')); assert.equal(await page.evaluate(() => window.__written), null); assert.equal(await page.locator('#loginUser').inputValue(), 'bob'); assert.equal(await page.locator('#loginPass').inputValue(), '');
      const downloadPromise = page.waitForEvent('download'); await page.locator('#exportAccounts').click(); const download = await downloadPromise; const bytes = fs.readFileSync(await download.path()); assert.ok(bytes.toString('utf8').includes('bob 123456789012\n')); assert.ok((await page.locator('#accountSourceLabel').textContent()).includes('已导出备份'));
      await page.locator('#loginPass').fill('123456789012'); await page.locator('#authSubmit').click(); await page.waitForSelector('#menuView:not([hidden])'); assert.equal(await page.locator('#menuUser').textContent(), 'bob'); await page.locator('#logoutFromMenu').click(); await page.waitForSelector('#authView:not([hidden])');
      await page.locator('#resetAccounts').click(); await page.waitForFunction(() => document.querySelector('#accountSourceLabel').textContent.includes('内置演示')); assert.equal(await page.locator('#confirmDialog').evaluate(el => el.open), false); assertNoErrors(page, errors, 'failed writeback');
    } finally { await context.close(); }
  });

  await test('experiment controls: π / e / integral validation and recovery', async () => {
    const { context, page, errors } = await openApp();
    try {
      await loginDemo(page); await enterLab(page, 'pi');
      await page.locator('#piSides').evaluate(el => { el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); await finalFrame(page);
      assert.equal(await page.locator('#piSidesValue').textContent(), '50 边'); assert.equal(await page.locator('#frameCounter').textContent(), '12 / 12'); assert.ok((await page.locator('#primaryValue').textContent()).startsWith('3.14107'));
      await page.selectOption('#ctl-piMethod', 'leibniz'); await page.selectOption('#ctl-piTerms', '10'); await finalFrame(page); assert.equal(await page.locator('#primaryValue').textContent(), '3.04183962');
      assert.ok((await page.locator('#frameCounter').textContent()).includes(' / '));
      await page.locator('#railNav [data-lab="e"]').click(); await page.selectOption('#ctl-eMax', '10'); await finalFrame(page); assert.equal(await page.locator('#primaryValue').textContent(), '2.7182818011'); assert.equal(await page.locator('#frameCounter').textContent(), '10 / 10');
      await page.locator('#railNav [data-lab="integral"]').last().click(); await finalFrame(page); assert.equal(await page.locator('#primaryValue').textContent(), '0.3332519531');
      await page.selectOption('#ctl-intFn', '3'); await fillId(page, 'ctl-intA', '1'); await fillId(page, 'ctl-intB', '2'); assert.equal(await page.locator('#runButton').evaluate(el => el.classList.contains('is-dirty')), true, 'typing does not recompute'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#primaryValue').textContent()).includes('被拒绝')); assert.ok((await page.locator('#controlError').textContent()).includes('没有定义')); assert.equal(await page.locator('#timeline').isDisabled(), true); assert.equal(await page.locator('#togglePlay').isDisabled(), true);
      await page.selectOption('#ctl-intFn', '0'); await fillId(page, 'ctl-intA', '0'); await fillId(page, 'ctl-intB', '1'); await page.selectOption('#ctl-intN', '8'); await submitLab(page); await finalFrame(page); assert.equal(await page.locator('#primaryValue').textContent(), '0.33203125'); assert.equal(await page.locator('#controlError').isVisible(), false);
      await page.selectOption('#ctl-intFn', '4'); await fillId(page, 'ctl-intA', '-0.5'); await fillId(page, 'ctl-intB', '1'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('没有定义'));
      await page.selectOption('#ctl-intFn', '5'); await fillId(page, 'ctl-intA', '708'); await fillId(page, 'ctl-intB', '709'); await submitLab(page); await finalFrame(page); assert.match(await page.locator('#primaryValue').textContent(), /^5\.191643681e307$/); assert.equal(await page.locator('#controlError').isVisible(), false);
      assertNoErrors(page, errors, 'pi-e-integral');
    } finally { await context.close(); }
  });

  await test('experiment controls: derivative guards, bisection trace, extrema modes/polynomials', async () => {
    const { context, page, errors } = await openApp();
    try {
      await loginDemo(page); await enterLab(page, 'derivative'); assert.equal(await page.locator('#primaryValue').textContent(), '0.3617541268');
      await page.selectOption('#ctl-derFn', '0'); await fillId(page, 'ctl-derX', '1'); await fillId(page, 'ctl-derH', '1e-20'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('步长过小'));
      await fillId(page, 'ctl-derH', '0.001'); await fillId(page, 'ctl-derX', '2'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '4'); assert.equal(await page.locator('#controlError').isVisible(), false);
      await page.selectOption('#ctl-derFn', '3'); await fillId(page, 'ctl-derX', '1.5707963267948966'); await fillId(page, 'ctl-derH', '0.000001'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('邻域'));
      await page.locator('#railNav [data-lab="root"]').last().click(); await finalFrame(page); assert.equal(await page.locator('#primaryValue').textContent(), '3.1415926536'); assert.equal(await page.locator('#frameCounter').textContent(), '39 / 39'); assert.ok((await page.locator('#metrics').textContent()).includes('39'));
      await page.locator('#dataTable').locator('xpath=ancestor::details').locator('summary').click(); await page.waitForSelector('#dataTable tbody tr'); assert.equal(await page.locator('#dataTable tbody tr').count(), 39); assert.equal(await page.locator('#dataTable tbody tr.is-current').count(), 1); assert.ok((await page.locator('#dataTable tbody tr').last().textContent()).includes('3.14159'));
      await page.locator('#timeline').evaluate(el => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); }); assert.equal(await page.locator('#frameCounter').textContent(), '01 / 39'); assert.equal(await page.locator('#dataTable tbody tr.is-current').count(), 1);
      await page.selectOption('#ctl-rootFn', '1'); await fillId(page, 'ctl-rootA', '1'); await fillId(page, 'ctl-rootB', '2'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('同号')); assert.ok((await page.locator('#primaryValue').textContent()).includes('被拒绝'));
      await page.selectOption('#ctl-rootFn', '0'); await fillId(page, 'ctl-rootA', '0'); await fillId(page, 'ctl-rootB', '2'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '1'); assert.ok((await page.locator('#frameCounter').textContent()).includes('01 / 01'));
      await page.locator('#railNav [data-lab="extremum"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '0'); assert.ok((await page.locator('#metrics').textContent()).includes('最小值'));
      await page.locator('#controls [data-action="segment"][data-name="extMode"][data-value="0"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '9'); assert.ok((await page.locator('#metrics').textContent()).includes('最大值')); assert.ok((await page.locator('#metrics').textContent()).includes('-2'), 'symmetric [-2,4] endpoints tie and C++ selects a valid optimal endpoint');
      await page.selectOption('#ctl-extFn', '1'); await fillId(page, 'ctl-extA', '-2'); await fillId(page, 'ctl-extB', '2'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '1'); await page.locator('#controls [data-action="segment"][data-name="extMode"][data-value="1"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '-27'); assert.ok((await page.locator('#metrics').textContent()).includes('-2'));
      await page.selectOption('#ctl-extFn', '2'); await fillId(page, 'ctl-extA', '-10'); await fillId(page, 'ctl-extB', '13'); await page.locator('#controls [data-action="segment"][data-name="extMode"][data-value="0"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '20736'); await shot(page, 'extremum-max-desktop');
      await page.selectOption('#ctl-extFn', '0'); await page.locator('#controls [data-action="segment"][data-name="extMode"][data-value="1"]').click(); await fillId(page, 'ctl-extA', '-1e100'); await fillId(page, 'ctl-extB', '1e100'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '0'); assert.ok((await page.locator('#metrics').textContent()).includes('1'));
      assertNoErrors(page, errors, 'derivative-root-extremum');
    } finally { await context.close(); }
  });

  await test('experiment controls: linear 2/3 order, singular errors, scaled pivoting; quadratic cases', async () => {
    const { context, page, errors } = await openApp();
    try {
      await loginDemo(page); await enterLab(page, 'linear'); assert.equal(await page.locator('#primaryValue').textContent(), 'x = (3, 1)');
      await page.selectOption('#ctl-linN', '3'); assert.equal(await page.locator('#controls [data-cell="linA"]').count(), 9); assert.equal(await page.locator('#controls [data-cell="linB"]').count(), 3); assert.equal(await page.locator('#primaryValue').textContent(), 'x = (2, 3, -1)');
      for (let i = 0; i < 9; i++) await page.locator('#controls [data-cell="linA"]').nth(i).fill('0'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('奇异')); assert.ok((await page.locator('#primaryValue').textContent()).includes('被拒绝'));
      await page.selectOption('#ctl-linN', '2'); assert.equal(await page.locator('#primaryValue').textContent(), 'x = (3, 1)');
      const scaledA = ['2e-13', '1', '1e-13', '1e-13'], scaledB = ['2', '2e-13']; for (let i = 0; i < 4; i++) await page.locator('#controls [data-cell="linA"]').nth(i).fill(scaledA[i]); for (let i = 0; i < 2; i++) await page.locator('#controls [data-cell="linB"]').nth(i).fill(scaledB[i]); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), 'x = (0, 2)'); assert.equal(await page.locator('#controlError').isVisible(), false);
      await page.locator('#railNav [data-lab="quadratic"]').last().click(); assert.equal(await page.locator('#primaryValue').textContent(), '2   ·   1');
      await page.locator('#controls [data-action="quad-preset"][data-index="2"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '1 + 2i   ·   1 − 2i');
      await page.locator('#controls [data-action="quad-preset"][data-index="1"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), 'x = 1'); assert.ok((await page.locator('#primaryLabel').textContent()).includes('相同'));
      await page.locator('#controls [data-action="quad-preset"][data-index="3"]').click(); assert.ok((await page.locator('#primaryValue').textContent()).includes('e154'));
      await fillId(page, 'ctl-quadA', '0'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('a不能为0'));
      await fillId(page, 'ctl-quadA', '1e-320'); await fillId(page, 'ctl-quadB', '0'); await fillId(page, 'ctl-quadC', '-1e308'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('超出'));
      await fillId(page, 'ctl-quadA', '1e-6'); await fillId(page, 'ctl-quadB', '1e8'); await fillId(page, 'ctl-quadC', '1e4'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '-0.0001   ·   -1e14'); assert.equal(await page.locator('#controlError').isVisible(), false);
      assertNoErrors(page, errors, 'linear-quadratic');
    } finally { await context.close(); }
  });

  await test('experiment controls: all matrix operations, exact overflow recovery; radix extremes; high-precision parser', async () => {
    const { context, page, errors } = await openApp();
    try {
      await loginDemo(page); await enterLab(page, 'matrix'); assert.equal(await page.locator('#primaryValue').textContent(), '[ 3, 2 ; 2, 4 ]');
      const expectMatrix = async (op, expected, setup) => { await page.selectOption('#ctl-matOp', op); if (setup) await setup(); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), expected, 'operation ' + op); assert.equal(await page.locator('#controlError').isVisible(), false); };
      await expectMatrix('add', '[ 3, 1 ; 1, 4 ]'); await expectMatrix('subtract', '[ 1, 1 ; -1, 0 ]'); await expectMatrix('transpose', '[ 2, 0 ; 1, 2 ]'); await expectMatrix('power', '[ 8, 12 ; 0, 8 ]', async () => { await fillId(page, 'ctl-matExponent', '3'); });
      await expectMatrix('multiply', '[ 3, 2 ; 2, 4 ]');
      for (const cell of ['matA0', 'matA1', 'matA2', 'matA3', 'matB0', 'matB1', 'matB2', 'matB3']) await page.locator(`[name="${cell}"]`).fill('0'); await page.locator('[name="matA0"]').fill('9223372036854775807'); await page.locator('[name="matB0"]').fill('2'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('超出 64 位'));
      await page.locator('[name="matA0"]').fill('4'); await page.locator('[name="matA1"]').fill('0'); await page.locator('[name="matA2"]').fill('0'); await page.locator('[name="matA3"]').fill('4'); await page.locator('[name="matB0"]').fill('0'); await page.locator('[name="matB1"]').fill('1'); await page.locator('[name="matB2"]').fill('-1'); await page.locator('[name="matB3"]').fill('0'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '[ 0, 4 ; -4, 0 ]');
      await page.locator('#railNav [data-lab="base"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '255'); await page.locator('#dataTable').count();
      await fillId(page, 'ctl-baseNumber', '255'); await page.selectOption('#ctl-baseIn', '10'); await page.selectOption('#ctl-baseOut', '16'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), 'FF'); await page.locator('#controls [data-action="segment"][data-name="baseCase"][data-value="2"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), 'ff');
      await fillId(page, 'ctl-baseNumber', '-9223372036854775808'); await page.selectOption('#ctl-baseIn', '10'); await page.selectOption('#ctl-baseOut', '16'); await submitLab(page); await page.locator('#controls [data-action="segment"][data-name="baseCase"][data-value="1"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '-8000000000000000');
      await fillId(page, 'ctl-baseNumber', 'G'); await page.selectOption('#ctl-baseIn', '16'); await page.selectOption('#ctl-baseOut', '10'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#controlError').textContent()).includes('不支持') || (await page.locator('#controlError').textContent()).includes('超出'));
      await page.locator('#railNav [data-lab="high"]').last().click(); assert.equal(await page.locator('#primaryValue').textContent(), '333333333033333333293');
      await page.locator('#controls [data-action="hp-preset"][data-index="1"]').click(); assert.equal(await page.locator('#primaryValue').textContent(), '9999999999999999999999999800000000000000000000000000'); assert.equal(await page.locator('#metrics .metric').first().textContent(), '十进制位数52');
      await fillId(page, 'ctl-hpExpression', '2*-3'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '-6');
      await fillId(page, 'ctl-hpExpression', '--3'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '3');
      await fillId(page, 'ctl-hpExpression', '-(1+2)'); await submitLab(page); assert.equal(await page.locator('#primaryValue').textContent(), '-3');
      await fillId(page, 'ctl-hpExpression', '1/0'); await submitLab(page); await page.waitForSelector('#controlError.is-error'); assert.ok((await page.locator('#primaryValue').textContent()).includes('被拒绝')); assert.ok((await page.locator('#controlError').textContent()).length > 3);
      await fillId(page, 'ctl-hpExpression', '1234567890123456789012345678901234567890*9876543210987654321098765432109876543210'); await submitLab(page); assert.match(await page.locator('#primaryValue').textContent(), /^\d{79,80}$/); await shot(page, 'high-huge-desktop'); assert.equal(await page.locator('#controlError').isVisible(), false);
      assertNoErrors(page, errors, 'matrix-radix-high');
    } finally { await context.close(); }
  });

  await test('reduced motion defaults to paused final frame; explicit play remains available', async () => {
    const { context, page, errors } = await openApp({ reducedMotion: 'reduce' });
    try {
      await loginDemo(page); await page.waitForTimeout(500); assert.equal(await page.locator('#menuView').isVisible(), true); await enterLab(page, 'e'); assert.equal(await page.locator('#primaryValue').textContent(), '2.7182818285'); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'false'); assert.equal(await page.locator('#frameCounter').textContent(), '20 / 20'); await page.waitForTimeout(350); assert.equal(await page.locator('#frameCounter').textContent(), '20 / 20'); await shot(page, 'reduced-e-desktop');
      await page.locator('#togglePlay').click(); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'true'); await page.waitForTimeout(650); const moved = await page.locator('#frameCounter').textContent(); assert.notEqual(moved, '20 / 20', 'explicit play starts from the first frame'); await page.locator('#togglePlay').click(); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'false'); assertNoErrors(page, errors, 'reduced');
    } finally { await context.close(); }
  });

  await test('compact laptop 1366×768: readable readout/transport without overlap, console usable', async () => {
    const { context, page, errors } = await openApp({ viewport: { width: 1366, height: 768 } });
    try {
      await loginDemo(page); await enterLab(page, 'matrix'); await page.waitForTimeout(350);
      const boxes = await page.evaluate(() => { const copy = document.querySelector('.readout-copy').getBoundingClientRect(), transport = document.querySelector('.transport').getBoundingClientRect(), timeline = document.querySelector('.timeline-wrap').getBoundingClientRect(); return { copy: { left: copy.left, right: copy.right, top: copy.top, bottom: copy.bottom }, transport: { left: transport.left, right: transport.right, top: transport.top, bottom: transport.bottom }, timelineTop: timeline.top, overflow: document.documentElement.scrollWidth - innerWidth }; });
      assert.ok(boxes.copy.right <= boxes.transport.left + 1, 'copy ends before transport begins'); assert.ok(boxes.copy.bottom <= boxes.timelineTop, 'copy stays above timeline'); assert.ok(boxes.overflow <= 0, 'no horizontal page overflow');
      assert.equal(await page.locator('#controls').evaluate(el => el.scrollHeight > el.clientHeight || el.closest('.control-console').scrollHeight >= el.closest('.control-console').clientHeight), true); await shot(page, 'matrix-laptop.png');
      await page.locator('#railNav [data-lab="high"]').click(); await page.waitForTimeout(250); assert.equal(await page.locator('#controlError').isVisible(), false); assertNoErrors(page, errors, 'laptop');
    } finally { await context.close(); }
  });

  await test('mobile 390×844: auth, menu, haptic-width layout, drawer navigation, no horizontal overflow', async () => {
    const { context, page, errors } = await openApp({ viewport: { width: 390, height: 844 }, mobile: true });
    try {
      await page.waitForTimeout(950); await shot(page, 'auth-mobile'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'auth no horizontal overflow');
      await loginDemo(page); await page.waitForTimeout(850); await shot(page, 'menu-mobile'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'menu no horizontal overflow');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(120); await enterLab(page, 'pi'); await page.waitForTimeout(650); await shot(page, 'lab-pi-mobile'); assert.equal(await page.evaluate(() => window.scrollY), 0, 'entering a lab resets document scroll on mobile');
      assert.equal(await page.locator('#mobileRailToggle').isVisible(), true); assert.equal(await page.locator('#railNav').isVisible(), false);
      await page.locator('#mobileRailToggle').click(); assert.equal(await page.locator('#mobileRailToggle').getAttribute('aria-expanded'), 'true'); assert.equal(await page.locator('#railNav').isVisible(), true); await shot(page, 'rail-mobile');
      await page.locator('#railNav [data-lab="root"]').click(); await page.waitForFunction(() => !document.querySelector('#railNav').classList.contains('is-open')); await page.waitForTimeout(500); assert.equal(await page.locator('#stageTitle').textContent(), '零点捕获 · 二分信标'); await finalFrame(page); await shot(page, 'lab-root-mobile');
      const boxes = await page.evaluate(() => { const copy = document.querySelector('.readout-copy').getBoundingClientRect(), transport = document.querySelector('.transport').getBoundingClientRect(), timeline = document.querySelector('.timeline-wrap').getBoundingClientRect(); return { copyBottom: copy.bottom, transportTop: transport.top, transportBottom: transport.bottom, timelineTop: timeline.top, overflow: document.documentElement.scrollWidth - innerWidth }; });
      assert.ok(boxes.copyBottom <= boxes.transportTop + 1, 'mobile readout stays above transport: ' + JSON.stringify(boxes)); assert.ok(boxes.transportBottom <= boxes.timelineTop + 1, 'mobile transport stays above timeline: ' + JSON.stringify(boxes)); assert.ok(boxes.overflow <= 0, 'lab no horizontal overflow');
      await page.locator('#stageCanvas').scrollIntoViewIfNeeded(); await page.locator('#togglePlay').click(); assert.equal(await page.locator('#togglePlay').getAttribute('aria-pressed'), 'true');
      await page.locator('#mobileRailToggle').click(); await page.locator('#railNav [data-lab="matrix"]').click(); await page.waitForTimeout(500); await shot(page, 'lab-matrix-mobile'); assert.equal(await page.evaluate(() => window.scrollY), 0,'switching lab via mobile drawer resets scroll'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'matrix console no horizontal overflow'); assert.equal(await page.locator('#controlError').isVisible(), false);
      await page.locator('#mobileRailToggle').click(); await page.locator('#railNav [data-lab="high"]').click(); await page.waitForTimeout(500); await page.locator('#runButton').scrollIntoViewIfNeeded(); await shot(page, 'lab-high-console-mobile'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'high console no horizontal overflow');
      await page.locator('#openInspector').count(); assertNoErrors(page, errors, 'mobile');
    } finally { await context.close(); }
  });

  await test('direct file:// launch: double-click offline app authenticates and computes without network', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 } }); const page = await context.newPage(); const errors = []; const external = [];
    page.on('pageerror', error => errors.push('pageerror: ' + String(error.message).slice(0, 600))); page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text().slice(0, 400)); });
    page.on('request', request => { if (!request.url().startsWith('file:') && !request.url().startsWith('data:')) external.push(request.url()); });
    try {
      await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'load' }); await page.waitForSelector('#bootCurtain.is-done', { state: 'attached', timeout: 20000 }); await loginDemo(page); await enterLab(page, 'integral'); await finalFrame(page);
      assert.equal(await page.locator('#primaryValue').textContent(), '0.3332519531'); assert.deepEqual(external, [], 'no external network requests'); assertNoErrors(page, errors, 'file://');
    } finally { await context.close(); }
  });

  await browser.close(); server.close();
  console.log(`\nbrowser.e2e.cjs: ${passed} passed, ${failed} failed`);
  if (failed) { console.error('Failed:', failures.join(' | ')); process.exit(1); }
})().catch(error => { console.error('Browser suite fatal:', String(error.stack || error).slice(0, 2200)); if (browser) browser.close().catch(() => {}); if (server) server.close(); process.exit(1); });
