/* ---- app.js · application state, native experiment builders, account integrity, animation ---- */
const $ = id => document.getElementById(id);
const mediaReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const state = {
  phase: 'boot', info: null, demoSnapshot: null, reducedMotion: mediaReduced.matches,
  authMode: 'login', authBusy: false,
  account: { mode: 'demo', name: '内置演示', handle: null, dirty: false, hasBackup: false },
  currentUser: '', active: 'pi', labs: createInitialLabs(), model: null,
  frameIndex: 0, elapsed: 0, playing: false, speed: 1, speedIndex: 0, visualClock: 0,
  evidence: { method: 'info', args: '', response: null }, toastTimer: 0
};
const SPEEDS = [1, 2, 4, 0.5];
let stageWidth = 0, stageHeight = 0, needsDraw = true, rafId = 0, lastTick = 0, cosmosClock = 0, cosmosNeedsDraw = true, resizeQueued = false;

/* ============================== boot & view transitions ============================== */
async function boot() {
  wireStaticEvents();
  drawCosmos($('cosmos'), window.innerWidth, window.innerHeight, 0, false);
  try {
    const info = await initializeNative();
    const injectedHash = document.querySelector('meta[name="math-viz-source"]').content;
    if (!/^[a-f0-9]{64}$/.test(injectedHash) || info.sourceHash !== injectedHash) throw new Error('产物源码指纹不一致：页面嵌入的核心不能证明来自当前构建。');
    state.info = info;
    state.demoSnapshot = getMemoryAccounts();
    const loaded = nativeInvoke('auth.reload');
    if (loaded.status !== 0) throw new Error('内置示例账号加载失败：' + (loaded.message || loaded.status));
    state.evidence = { method: 'info', args: '', response: info };
    fillFingerprint();
    enterAuth();
    $('bootCurtain').classList.add('is-done');
    lastTick = performance.now();
    rafId = requestAnimationFrame(tick);
  } catch (error) {
    const curtain = $('bootCurtain'); curtain.classList.add('has-error');
    $('bootFailure').hidden = false;
    $('bootStatus').textContent = '原生核心未能启动';
    $('bootErrorText').textContent = error && error.message ? error.message : String(error);
  }
}

function revealView(id) {
  for (const name of ['authView', 'menuView', 'labView']) $(name).hidden = name !== id;
  // Mobile views scroll as documents; each act / experiment starts at its masthead.
  const scrollRoot = document.documentElement, priorBehavior = scrollRoot.style.scrollBehavior;
  scrollRoot.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); scrollRoot.style.scrollBehavior = priorBehavior;
  const target = $(id); target.classList.remove('is-entering'); void target.offsetWidth; target.classList.add('is-entering');
}
function fillFingerprint() {
  if (!state.info) return;
  $('factProduct').textContent = state.info.product + ' · ' + state.info.title;
  $('factApi').textContent = 'v' + state.info.api + ' · typed JSON status';
  $('factToolchain').textContent = state.info.toolchain;
  $('factSourceHash').textContent = state.info.sourceHash;
  if ($('menuSourceBadge')) $('menuSourceBadge').textContent = 'SOURCE · ' + state.info.sourceHash.slice(0, 10) + '…';
}
function enterAuth() {
  state.phase = 'auth'; revealView('authView');
  $('authView').setAttribute('aria-labelledby', 'authHeroTitle');
  syncAuthMode('login'); clearSensitiveForm(); showAuthMessage('', '');
  updateAccountUi(); needsDraw = true;
}
function enterMenu() {
  state.phase = 'menu'; $('menuUser').textContent = state.currentUser; $('menuUserInline').textContent = state.currentUser;
  renderSectors(); revealView('menuView'); updateAccountUi();
}
function clearSensitiveForm() {
  for (const id of ['loginUser', 'loginPass', 'regClass', 'regName', 'regPass']) $(id).value = '';
  for (const id of ['loginPass', 'regClass', 'regPass']) $(id).type = 'password';
  [['togglePassword', 'loginPass'], ['toggleRegPassword', 'regPass']].forEach(([buttonId, inputId]) => setReveal(buttonId, inputId, false));
}
function logout() {
  if (state.authBusy) return;
  state.currentUser = ''; state.model = null; state.playing = false;
  closeMobileRail(); enterAuth(); $('loginUser').focus();
}
function showToast(message) {
  const toast = $('toast'); toast.textContent = message; toast.hidden = false; toast.classList.remove('is-leaving');
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => { toast.hidden = true; }, 3300);
}

/* ============================== selectors / navigation ============================== */
function renderSectors() {
  const grid = $('sectorGrid'); grid.textContent = '';
  for (const sector of SECTORS) {
    const card = document.createElement('article'); card.className = 'sector-card'; card.style.setProperty('--accent', sector.accent); card.style.setProperty('--rgb', sector.rgb);
    const head = document.createElement('div'); head.className = 'sector-head';
    const glyph = document.createElement('span'); glyph.className = 'sector-glyph'; glyph.setAttribute('aria-hidden', 'true'); glyph.textContent = sector.glyph;
    const copy = document.createElement('div'); copy.className = 'sector-head-copy';
    const index = document.createElement('div'); index.className = 'sector-index'; const left = document.createElement('span'); left.textContent = 'SECTOR ' + sector.index; const right = document.createElement('em'); right.textContent = sector.en + ' · ' + sector.ids.length + ' LABS'; index.append(left, right);
    const heading = document.createElement('h2'); heading.textContent = sector.title; const italic = document.createElement('small'); italic.textContent = sector.italic; heading.append(italic); copy.append(index, heading); head.append(glyph, copy);
    const desc = document.createElement('p'); desc.className = 'sector-desc'; desc.textContent = sector.desc;
    const labs = document.createElement('div'); labs.className = 'sector-labs';
    for (const id of sector.ids) {
      const meta = LAB_META[id]; const button = document.createElement('button'); button.type = 'button'; button.className = 'lab-chip'; button.dataset.lab = id; button.setAttribute('aria-label', '进入实验：' + meta.title);
      const g = document.createElement('span'); g.className = 'chip-glyph'; g.setAttribute('aria-hidden', 'true'); g.textContent = meta.glyph;
      const label = document.createElement('span'); label.textContent = meta.short;
      const arrow = document.createElement('span'); arrow.className = 'chip-arrow'; arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '→';
      button.append(g, label, arrow); labs.append(button);
    }
    card.append(head, desc, labs); grid.append(card);
  }
}
function renderRail() {
  const nav = $('railNav'); nav.textContent = '';
  for (const sector of SECTORS) {
    const group = document.createElement('div'); group.className = 'rail-group'; group.style.setProperty('--rail-accent', sector.accent);
    const title = document.createElement('div'); title.className = 'rail-group-title'; const t = document.createElement('span'); t.textContent = sector.en + ' · ' + sector.title; const dot = document.createElement('i'); dot.setAttribute('aria-hidden', 'true'); title.append(t, dot);
    group.append(title);
    for (const id of sector.ids) {
      const meta = LAB_META[id]; const b = document.createElement('button'); b.type = 'button'; b.dataset.lab = id; b.className = 'rail-link' + (id === state.active ? ' is-active' : ''); if (id === state.active) b.setAttribute('aria-current', 'page');
      const g = document.createElement('span'); g.className = 'rail-glyph'; g.setAttribute('aria-hidden', 'true'); g.textContent = meta.glyph;
      const label = document.createElement('span'); label.textContent = meta.short;
      const n = document.createElement('span'); n.className = 'rail-number'; n.textContent = meta.no;
      b.append(g, label, n); group.append(b);
    }
    nav.append(group);
  }
}
function closeMobileRail() { $('railNav').classList.remove('is-open'); $('mobileRailToggle').setAttribute('aria-expanded', 'false'); }
function selectLab(id) {
  if (!LAB_META[id]) return;
  state.active = id; const meta = LAB_META[id]; const root = $('labView');
  root.style.setProperty('--accent', meta.accent); root.style.setProperty('--accent-rgb', meta.rgb); root.style.setProperty('--accent2', meta.accent2);
  state.phase = 'lab'; state.currentUser && ($('railUser').textContent = state.currentUser);
  closeMobileRail(); $('labView').hidden = false; renderRail();
  $('labSectorEn').textContent = SECTORS.find(s => s.id === meta.sector).en;
  $('labTitleCrumb').textContent = meta.title; $('stageTitle').textContent = meta.title; $('stageEn').textContent = meta.en; $('stageGlyph').textContent = meta.glyph;
  $('stageKicker').textContent = meta.kicker; $('consoleIndex').textContent = meta.no; $('envSourcePath').textContent = meta.source;
  document.title = meta.title + ' · ' + PRODUCT.title;
  $('controls').textContent = ''; $('metrics').textContent = ''; $('primaryLabel').textContent = '当前观测值'; $('primaryValue').textContent = '正在演算…'; $('primarySub').textContent = meta.kicker;
  renderControls(); rebuild(true); revealView('labView');
  requestAnimationFrame(() => { resizeStage(); needsDraw = true; });
}

/* ============================== control deck rendering ============================== */
function optionsHtml(options, selected) { return options.map(option => '<option value="' + escapeHtml(option.value) + '"' + (String(option.value) === String(selected) ? ' selected' : '') + '>' + escapeHtml(option.label) + '</option>').join(''); }
function selectField(label, small, name, options, selected, wide = false) { return '<div class="control-field' + (wide ? ' is-wide' : '') + '"><label for="ctl-' + name + '">' + label + '<small>' + small + '</small></label><select id="ctl-' + name + '" name="' + name + '">' + optionsHtml(options, selected) + '</select></div>'; }
function textField(label, small, name, value, opts = {}) { return '<div class="control-field' + (opts.wide ? ' is-wide' : '') + '"><label for="ctl-' + name + '">' + label + '<small>' + small + '</small></label>' + (opts.multiline ? '<textarea id="ctl-' + name + '" name="' + name + '" rows="2" spellcheck="false" maxlength="4096" placeholder="' + escapeHtml(opts.placeholder || '') + '">' + escapeHtml(value) + '</textarea>' : '<input id="ctl-' + name + '" name="' + name + '" type="text" inputmode="' + (opts.textMode || 'text') + '" spellcheck="false" maxlength="' + (opts.maxLength || 48) + '" value="' + escapeHtml(value) + '" placeholder="' + escapeHtml(opts.placeholder || '') + '">') + '</div>'; }
function rangeField(label, small, id, name, min, max, step, value, display) { return '<div class="control-field is-wide"><label for="' + id + '">' + label + '<small>' + small + '</small></label><div class="range-wrap"><input id="' + id + '" name="' + name + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + escapeHtml(value) + '" data-display="' + id + 'Value"><output class="range-value" id="' + id + 'Value" for="' + id + '">' + escapeHtml(display) + '</output></div></div>'; }
function segmentedHtml(name, options, selected) { return '<div class="segmented" role="group" aria-label="选择模式">' + options.map(option => '<button type="button" data-action="segment" data-name="' + name + '" data-value="' + escapeHtml(option.value) + '" class="' + (String(option.value) === String(selected) ? 'is-active' : '') + '" aria-pressed="' + (String(option.value) === String(selected)) + '">' + escapeHtml(option.label) + '</button>').join('') + '</div>'; }

function matrixEditor(label, small, name, cells, cols) {
  let html = '<div class="matrix-control"><span class="matrix-label">' + label + '<small>' + small + '</small></span><div class="matrix-cells ' + (cols === 2 ? 'two-cols' : 'three-cols') + '">';
  cells.forEach((cell, index) => { html += '<input type="text" inputmode="numeric" spellcheck="false" maxlength="22" aria-label="' + label + ' 第 ' + (Math.floor(index / cols) + 1) + ' 行第 ' + (index % cols + 1) + ' 列" name="' + name + index + '" data-cell="' + name + '" data-index="' + index + '" value="' + escapeHtml(cell) + '">'; });
  return html + '</div></div>';
}

function renderControls() {
  const id = state.active, c = state.labs[id]; let html = '';
  if (id === 'pi') {
    html += selectField('近似方法', 'ALGORITHM', 'piMethod', [{ value: 'circle', label: '割圆术 · 内接正多边形' }, { value: 'leibniz', label: 'Leibniz · 交替级数' }], c.method, true);
    if (c.method === 'circle') html += rangeField('内接边数 n', '3 — 192', 'piSides', 'piSides', 3, 192, 1, c.sides, c.sides + ' 边') + '<p class="control-hint">每条边都由 <code>src/pi.cpp</code> 的 <code>inscribed_pi_value(n)</code> 重算；松开滑块后开始新的观测。</p>';
    else html += selectField('级数项数', 'TERMS', 'piTerms', [10, 100, 1000, 10000, 100000].map(v => ({ value: v, label: v.toLocaleString('en-US') + ' 项' })), c.terms, true) + '<p class="control-hint">奇数项为正、偶数项为负，每一项都重新进入 C++ 的 Leibniz 循环。项数越大，收敛越慢却越接近参考星轨。</p>';
  } else if (id === 'e') {
    html += selectField('展开阶数 n', '1 — 20', 'eMax', [5, 10, 15, 20].map(v => ({ value: v, label: '前 ' + v + ' 阶' })), c.maxN, true) + '<p class="control-hint">C++ 逐阶执行除法和累加；每条光芒对应一帧真实返回的 <code>term = 1/n!</code> 与部分和。</p>';
  } else if (id === 'integral') {
    html += selectField('被积函数 f(x)', 'FUNCTION', 'intFn', INTEGRAND_UI.map(f => ({ value: f.id, label: f.name })), c.fnId, true);
    html += '<div class="control-row">' + textField('下界 a', 'LOWER', 'intA', c.a, { textMode: 'decimal' }) + textField('上界 b', 'UPPER', 'intB', c.b, { textMode: 'decimal' }) + '</div>' + selectField('划分精度 n', 'PARTITIONS', 'intN', [8, 16, 32, 64, 128].map(v => ({ value: v, label: v + ' 等分' })), c.n, true) + '<p class="control-hint">先由 C++ 检查整个区间的定义域；跨过 tan 极点或 ln 负半轴会被明确拒绝，而不是给出看似有限的数字。</p>';
  } else if (id === 'derivative') {
    html += selectField('函数 f(x)', 'FUNCTION', 'derFn', INTEGRAND_UI.map(f => ({ value: f.id, label: f.name })), c.fnId, true) + '<div class="control-row">' + textField('求导点 x', 'POINT', 'derX', c.x, { textMode: 'decimal' }) + textField('步长 h', 'STEP > 0', 'derH', c.h, { textMode: 'decimal' }) + '</div>' + '<p class="control-hint">C++ 返回 x−h 与 x+h 的割线斜率，并检查整个邻域。步长过小到三点无法区分时会拒绝相消结果。</p>';
  } else if (id === 'root') {
    html += selectField('目标函数 f(x)', 'FUNCTION', 'rootFn', ZERO_UI.map(f => ({ value: f.id, label: f.name })), c.fnId, true) + '<div class="control-row">' + textField('区间左端 a', 'LEFT', 'rootA', c.a, { textMode: 'decimal' }) + textField('区间右端 b', 'RIGHT', 'rootB', c.b, { textMode: 'decimal' }) + '</div>' + '<p class="control-hint">画布逐帧回放 C++ 真实返回的二分区间、中心与函数值。端点同号时不会伪装成“找到零点”。</p>';
  } else if (id === 'extremum') {
    html += selectField('示例函数', 'FUNCTION', 'extFn', EXTREMUM_UI.map(f => ({ value: f.id, label: f.name })), c.fnId, true);
    html += '<div class="control-field is-wide"><span class="control-label" id="extModeLabel">寻优目标 <small>OBJECTIVE</small></span><div class="segmented" role="group" aria-labelledby="extModeLabel"><button type="button" data-action="segment" data-name="extMode" data-value="1" class="' + (c.mode === '1' ? 'is-active' : '') + '" aria-pressed="' + (c.mode === '1') + '">最小值</button><button type="button" data-action="segment" data-name="extMode" data-value="0" class="' + (c.mode === '0' ? 'is-active' : '') + '" aria-pressed="' + (c.mode === '0') + '">最大值</button></div></div>';
    html += '<div class="control-row">' + textField('区间左端 a', 'LEFT', 'extA', c.a, { textMode: 'decimal' }) + textField('区间右端 b', 'RIGHT', 'extB', c.b, { textMode: 'decimal' }) + '</div>' + '<p class="control-hint">对三个内置多项式，C++ 利用严格单调性与对称性直接返回精确最优位置，覆盖极宽区间和重根附近的平坦区域。</p>';
  } else if (id === 'linear') {
    const n = Number(c.n); const presets = [2, 3].map(v => ({ value: v, label: v + ' 阶方程组' }));
    html += selectField('方程组阶数', 'DIMENSION', 'linN', presets, c.n, true);
    html += '<div class="matrix-pair">' + matrixEditor('系数矩阵 A', n + ' × ' + n, 'linA', c.A.flat(), n) + matrixEditor('常数向量 b', n + ' × 1', 'linB', c.b.flat(), 1) + '</div>' + '<p class="control-hint">采用真正的按行尺度列主元：先比 <code>|Aᵢₖ| / 行尺度</code> 再判主元，避免良态的缩放方程组被误判为奇异。</p>';
  } else if (id === 'quadratic') {
    html += '<div class="control-row three">' + textField('二次项 a', 'a ≠ 0', 'quadA', c.a, { textMode: 'decimal', maxLength: 36 }) + textField('一次项 b', 'b', 'quadB', c.b, { textMode: 'decimal', maxLength: 36 }) + textField('常数项 c', 'c', 'quadC', c.c, { textMode: 'decimal', maxLength: 36 }) + '</div>';
    html += '<div class="control-field is-wide"><span class="control-label">快速星图 <small>PRESETS</small></span><div class="preset-row">' + QUADRATIC_PRESETS.map((p, i) => '<button type="button" class="preset-chip" data-action="quad-preset" data-index="' + i + '">' + escapeHtml(p.label) + '</button>').join('') + '</div></div><p class="control-hint">内部用更宽的中间范围稳定求根；若真实根超出 double 可表示范围会明确报错，不会打印 <code>±inf</code> 冒充答案。</p>';
  } else if (id === 'matrix') {
    html += selectField('运算', 'OPERATION', 'matOp', [{ value: 'multiply', label: '矩阵乘法 A · B' }, { value: 'add', label: '矩阵加法 A + B' }, { value: 'subtract', label: '矩阵减法 A − B' }, { value: 'power', label: '矩阵幂 Aⁿ' }, { value: 'transpose', label: '转置 Aᵀ' }], c.op, true);
    if (c.op === 'power') html += textField('幂指数 n', '0 — 10⁹', 'matExponent', c.exponent, { textMode: 'numeric', maxLength: 10 });
    html += '<div class="matrix-pair">' + matrixEditor(c.op === 'transpose' ? '矩阵 A' : '矩阵 A · 2 × 2', 'LONG LONG', 'matA', c.A, 2) + (['power', 'transpose'].includes(c.op) ? '<div></div>' : matrixEditor('矩阵 B · 2 × 2', 'LONG LONG', 'matB', c.B, 2)) + '</div><p class="control-hint">64 位整数逐项精确累加，只有完整求和后的结果才决定是否越界；输入与输出都以十进制字符串传递，避免 JavaScript 丢失低位。</p>';
  } else if (id === 'base') {
    const bases = Array.from({ length: 35 }, (_, i) => ({ value: i + 2, label: i + 2 + ' 进制' }));
    html += textField('待转换数字', 'LITERAL', 'baseNumber', c.number, { textMode: 'text', maxLength: 80, wide: true }) + '<div class="control-row">' + selectField('输入进制', 'FROM', 'baseIn', bases, c.inBase) + selectField('输出进制', 'TO', 'baseOut', bases, c.outBase) + '</div>';
    html += '<div class="control-field is-wide"><span class="control-label" id="baseCaseLabel">字母大小写 <small>GLYPH CASE</small></span><div class="segmented" role="group" aria-labelledby="baseCaseLabel"><button type="button" data-action="segment" data-name="baseCase" data-value="1" class="' + (c.letterCase === '1' ? 'is-active' : '') + '" aria-pressed="' + (c.letterCase === '1') + '">大写 A–Z</button><button type="button" data-action="segment" data-name="baseCase" data-value="2" class="' + (c.letterCase === '2' ? 'is-active' : '') + '" aria-pressed="' + (c.letterCase === '2') + '">小写 a–z</button></div></div><p class="control-hint">幅值用无符号宽度解析，因此负的 <code>LLONG_MIN</code> 也能原样转换；单独的负号不再是合法的零。</p>';
  } else if (id === 'high') {
    html += textField('高精度整数表达式', 'BIG INTEGER · 4096 CHAR MAX', 'hpExpression', c.expression, { multiline: true, wide: true, placeholder: '支持任意长度的整数、+ − * / 与 () [] {}' }) + '<div class="control-field is-wide"><span class="control-label">经典星图 <small>PRESETS</small></span><div class="preset-row">' + HP_PRESETS.map((p, i) => '<button type="button" class="preset-chip" data-action="hp-preset" data-index="' + i + '">' + escapeHtml(p.label) + '</button>').join('') + '</div></div><p class="control-hint">迭代式运算符栈解析，支持任意一元正负号；<code>2*-3</code>、<code>--3</code>、<code>-(1+2)</code> 都由 C++ 正确处理，过程中不使用 JavaScript 整数或浮点计算。</p>';
  }
  $('controls').innerHTML = html;
}

function collectControls() {
  const id = state.active, c = state.labs[id];
  if (id === 'pi') { c.method = $('ctl-piMethod').value; if (c.method === 'circle') c.sides = $('piSides').value; else c.terms = $('ctl-piTerms').value; }
  else if (id === 'e') c.maxN = $('ctl-eMax').value;
  else if (id === 'integral') { c.fnId = $('ctl-intFn').value; c.a = $('ctl-intA').value; c.b = $('ctl-intB').value; c.n = $('ctl-intN').value; }
  else if (id === 'derivative') { c.fnId = $('ctl-derFn').value; c.x = $('ctl-derX').value; c.h = $('ctl-derH').value; }
  else if (id === 'root') { c.fnId = $('ctl-rootFn').value; c.a = $('ctl-rootA').value; c.b = $('ctl-rootB').value; }
  else if (id === 'extremum') { c.fnId = $('ctl-extFn').value; c.a = $('ctl-extA').value; c.b = $('ctl-extB').value; }
  else if (id === 'linear') { c.n = $('ctl-linN').value; c.A = Array.from(document.querySelectorAll('[data-cell="linA"]')).map(input => input.value); c.b = Array.from(document.querySelectorAll('[data-cell="linB"]')).map(input => input.value); }
  else if (id === 'quadratic') { c.a = $('ctl-quadA').value; c.b = $('ctl-quadB').value; c.c = $('ctl-quadC').value; }
  else if (id === 'matrix') { c.op = $('ctl-matOp').value; if ($('ctl-matExponent')) c.exponent = $('ctl-matExponent').value; c.A = Array.from(document.querySelectorAll('[data-cell="matA"]')).map(input => input.value); const visibleB = document.querySelectorAll('[data-cell="matB"]'); if (visibleB.length) c.B = Array.from(visibleB).map(input => input.value); }
  else if (id === 'base') { c.number = $('ctl-baseNumber').value; c.inBase = $('ctl-baseIn').value; c.outBase = $('ctl-baseOut').value; }
  else if (id === 'high') c.expression = $('ctl-hpExpression').value;
}
function syncSegments(name, value) { document.querySelectorAll('[data-action="segment"][data-name="' + name + '"]').forEach(button => { const active = button.dataset.value === String(value); button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); }); }
function onControlsClick(event) {
  const button = event.target.closest('button[data-action]'); if (!button) return;
  const action = button.dataset.action, c = state.labs[state.active];
  if (action === 'segment') { const name = button.dataset.name, value = button.dataset.value; collectControls(); if (name === 'extMode') { c.mode = value; syncSegments(name, value); } else if (name === 'baseCase') { c.letterCase = value; syncSegments(name, value); } rebuild(true); }
  else if (action === 'quad-preset') { const preset = QUADRATIC_PRESETS[Number(button.dataset.index)]; if (preset) { c.a = preset.a; c.b = preset.b; c.c = preset.c; renderControls(); rebuild(true); } }
  else if (action === 'hp-preset') { const preset = HP_PRESETS[Number(button.dataset.index)]; if (preset) { c.expression = preset.expr; renderControls(); rebuild(true); } }
}
function onControlsInput(event) {
  const input = event.target;
  if (input.matches('input[type="range"][data-display]')) { const output = $(input.dataset.display); if (output) output.textContent = input.id === 'piSides' ? input.value + ' 边' : input.value; }
  else if (input.matches('input[type="text"], textarea')) { $('runButton').classList.add('is-dirty'); hideControlError(); }
}
function onControlsChange(event) {
  const target = event.target; if (!target.matches('select, input[type="range"]')) return;
  const c = state.labs[state.active];
  if (target.name === 'piMethod') { c.method = target.value; renderControls(); rebuild(true); }
  else if (target.name === 'linN') { const preset = LINEAR_PRESETS[Number(target.value)]; if (preset) { c.n = target.value; c.A = preset.A.flat(); c.b = [...preset.b]; renderControls(); rebuild(true); } }
  else if (target.name === 'matOp') { c.op = target.value; renderControls(); rebuild(true); }
  else { collectControls(); rebuild(true); }
}

/* ============================== native model builders ============================== */
function failedModel(labId, response, method, args) { return { labId, error: response.message || response.error || '原生核心未返回可用结果。', evidence: { method, args, response } }; }
function frameSchedule(n) { const fractions = [.08, .16, .25, .35, .46, .58, .70, .82, .92, 1]; const values = fractions.map(f => clamp(Math.round(n * f), 1, n)); values.push(n); return [...new Set(values)].sort((a, b) => a - b); }

function buildModel(id) {
  const c = state.labs[id];
  if (id === 'pi') {
    if (c.method === 'circle') {
      const sides = clamp(Math.round(Number(c.sides) || 3), 3, 192); const levels = [3, 4, 5, 6, 8, 10, 12, 16, 24, 32, 48, 64, 96, 128, 160, 192].filter(v => v <= sides); if (levels[levels.length - 1] !== sides) levels.push(sides);
      const ref = nativeFields('pi.inscribed', [1000000]); if (ref.status !== 0) return failedModel(id, ref, 'pi.inscribed', '1000000');
      const frames = []; let lastEnvelope = null;
      for (const n of levels) { const r = nativeFields('pi.inscribed', [n]); if (r.status !== 0) return failedModel(id, r, 'pi.inscribed', String(n)); frames.push({ n, value: r.value }); lastEnvelope = { method: 'pi.inscribed', args: String(n), response: r }; }
      return { labId: id, variant: 'circle', frames, ref: ref.value, frameMs: frames.length > 22 ? 230 : 320, evidence: lastEnvelope, letterCaseLabel: 'UNIT RADIUS' };
    }
    const terms = clamp(Math.round(Number(c.terms) || 10), 1, 100000); const levels = LEIBNIZ_SCHEDULE.filter(v => v <= terms); if (levels[levels.length - 1] !== terms) levels.push(terms);
    const ref = nativeFields('pi.inscribed', [1000000]); if (ref.status !== 0) return failedModel(id, ref, 'pi.inscribed', '1000000');
    const frames = []; let lastEnvelope = null;
    for (const n of levels) { const r = nativeFields('pi.leibniz', [n]); if (r.status !== 0) return failedModel(id, r, 'pi.leibniz', String(n)); frames.push({ n, value: r.value }); lastEnvelope = { method: 'pi.leibniz', args: String(n), response: r }; }
    return { labId: id, variant: 'leibniz', frames, ref: ref.value, maxTerms: terms, frameMs: frames.length > 30 ? 165 : 250, evidence: lastEnvelope };
  }
  if (id === 'e') {
    const maxN = clamp(Math.round(Number(c.maxN) || 20), 1, 20); const frames = []; let lastEnvelope = null;
    for (let n = 1; n <= maxN; n++) { const r = nativeFields('e.frame', [n]); if (r.status !== 0) return failedModel(id, r, 'e.frame', String(n)); frames.push({ n, value: r.value, term: r.term }); lastEnvelope = { method: 'e.frame', args: String(n), response: r }; }
    const ref = nativeFields('e.frame', [20]);
    return { labId: id, frames, ref: ref.value, frameMs: 280, evidence: lastEnvelope };
  }
  if (id === 'integral') {
    const fnId = Number(c.fnId), a = Number(c.a.trim()), b = Number(c.b.trim()), n = Number(c.n);
    const schedule = frameSchedule(Number.isFinite(n) && n > 0 ? n : 1); const frames = []; let lastEnvelope = null;
    for (const k of schedule) {
      const r = nativeFields('integral.solve', [fnId, c.a.trim(), c.b.trim(), k]); if (r.status !== 0) return failedModel(id, r, 'integral.solve', [fnId, c.a.trim(), c.b.trim(), k].join(' | '));
      const slices = [];
      for (let i = 0; i < k; i++) { const s = nativeFields('integral.slice', [fnId, c.a.trim(), c.b.trim(), k, i]); if (s.status !== 0) return failedModel(id, s, 'integral.slice', [fnId, c.a.trim(), c.b.trim(), k, i].join(' | ')); slices.push({ x: s.x, width: s.width, value: s.value }); }
      frames.push({ n: k, value: r.value, slices }); lastEnvelope = { method: 'integral.solve', args: [fnId, c.a.trim(), c.b.trim(), k].join(' | '), response: r };
    }
    const curve = []; const sampleCount = 160;
    for (let i = 0; i < sampleCount; i++) { const x = a + (b - a) * i / (sampleCount - 1); const v = nativeFields('eval', ['integrand', fnId, String(x)]); if (v.status !== 0) return failedModel(id, v, 'eval', 'integrand | ' + fnId + ' | ' + x); curve.push({ x, y: v.value }); }
    return { labId: id, variant: 'integral', frames, curve, a, b, n, fnName: INTEGRAND_UI[fnId] ? INTEGRAND_UI[fnId].name : String(fnId), frameMs: 440, evidence: lastEnvelope };
  }
  if (id === 'derivative') {
    const fnId = Number(c.fnId); const args = [fnId, c.x.trim(), c.h.trim()]; const r = nativeFields('derivative.solve', args); if (r.status !== 0) return failedModel(id, r, 'derivative.solve', args.join(' | '));
    const center = nativeFields('eval', ['integrand', fnId, String(r.x)]); if (center.status !== 0) return failedModel(id, center, 'eval', 'integrand | ' + fnId + ' | ' + r.x);
    const half = Math.max(Math.abs(r.h) * 3.2, Math.min(1.8, Math.max(.36, Math.abs(r.x) * .25 + .36))); const curve = [];
    for (let i = 0; i < 220; i++) { const x = r.x - half + 2 * half * i / 219; const v = nativeFields('eval', ['integrand', fnId, String(x)]); if (v.status !== 0) return failedModel(id, v, 'eval', 'integrand | ' + fnId + ' | ' + x); curve.push({ x, y: v.value }); }
    return { labId: id, frames: [{ index: 0 }], response: r, centerValue: center.value, curve, windowHalf: half, fnName: INTEGRAND_UI[fnId] ? INTEGRAND_UI[fnId].name : String(fnId), frameMs: 500, evidence: { method: 'derivative.solve', args: args.join(' | '), response: r } };
  }
  if (id === 'root') {
    const fnId = Number(c.fnId); const args = [fnId, c.a.trim(), c.b.trim()]; const r = nativeFields('zero.solve', args); if (r.status !== 0 && r.status !== 4) return failedModel(id, r, 'zero.solve', args.join(' | '));
    const a = Number(c.a.trim()), b = Number(c.b.trim()); const frames = r.steps.map((step, i) => ({ ...step, index: i + 1, isLast: i === r.steps.length - 1 }));
    if (!frames.length) frames.push({ left: a, right: b, mid: r.root, fmid: r.residual, index: 0, isLast: true });
    const pad = (b - a) * .1; const curve = [];
    for (let i = 0; i < 220; i++) { const x = a - pad + (b - a + 2 * pad) * i / 219; const v = nativeFields('eval', ['zero', fnId, String(x)]); if (v.status !== 0) return failedModel(id, v, 'eval', 'zero | ' + fnId + ' | ' + x); curve.push({ x, y: v.value }); }
    return { labId: id, frames, response: r, curve, a, b, fnName: ZERO_UI[fnId] ? ZERO_UI[fnId].name : String(fnId), frameMs: frames.length > 20 ? 185 : 380, evidence: { method: 'zero.solve', args: args.join(' | '), response: r }, isLast(frame) { return frame.isLast; } };
  }
  if (id === 'extremum') {
    const fnId = Number(c.fnId); const args = [fnId, c.mode, c.a.trim(), c.b.trim()]; const r = nativeFields('extremum.solve', args); if (r.status !== 0) return failedModel(id, r, 'extremum.solve', args.join(' | '));
    const a = Number(c.a.trim()), b = Number(c.b.trim()); const curve = [];
    for (let i = 0; i < 230; i++) { const x = a + (b - a) * i / 229; const v = nativeFields('eval', ['extremum', fnId, String(x)]); if (v.status !== 0) return failedModel(id, v, 'eval', 'extremum | ' + fnId + ' | ' + x); curve.push({ x, y: v.value }); }
    return { labId: id, frames: [{ index: 0 }], response: r, curve, a, b, fnName: EXTREMUM_UI[fnId] ? EXTREMUM_UI[fnId].name : String(fnId), frameMs: 500, evidence: { method: 'extremum.solve', args: args.join(' | '), response: r } };
  }
  if (id === 'linear') {
    const n = Number(c.n); const args = [n, ...c.A.flat(), ...c.b]; const r = nativeFields('linear.solve', args); if (r.status !== 0) return failedModel(id, r, 'linear.solve', args.join(' | '));
    const coefficients = c.A.flat().map(v => Number(v)); const equations = []; if (n === 2 && coefficients.length === 4 && coefficients.every(Number.isFinite)) { for (let i = 0; i < 2; i++) equations.push([coefficients[i * 2], coefficients[i * 2 + 1], Number(c.b[i])]); }
    return { labId: id, frames: [{ index: 0 }], response: r, equations, n, frameMs: 500, evidence: { method: 'linear.solve', args: args.join(' | '), response: r } };
  }
  if (id === 'quadratic') {
    const args = [c.a.trim(), c.b.trim(), c.c.trim()]; const r = nativeFields('quadratic.solve', args); if (r.status !== 0) return failedModel(id, r, 'quadratic.solve', args.join(' | '));
    return { labId: id, frames: [{ index: 0 }], response: r, frameMs: 500, evidence: { method: 'quadratic.solve', args: args.join(' | '), response: r } };
  }
  if (id === 'matrix') {
    const method = 'matrix.' + c.op; let args; let symbolic; let operationLabel;
    if (c.op === 'power') { args = [2, 2, c.exponent.trim(), ...c.A]; symbolic = 'A^' + c.exponent.trim(); operationLabel = 'MATRIX POWER'; }
    else if (c.op === 'transpose') { args = [2, 2, ...c.A]; symbolic = 'Aᵀ'; operationLabel = 'TRANSPOSE'; }
    else { args = [2, 2, 2, 2, ...c.A, ...c.B]; symbolic = c.op === 'multiply' ? 'A · B' : c.op === 'add' ? 'A + B' : 'A − B'; operationLabel = c.op === 'multiply' ? 'MATRIX PRODUCT' : c.op === 'add' ? 'MATRIX SUM' : 'MATRIX DIFFERENCE'; }
    const r = nativeFields(method, args); if (r.status !== 0) return failedModel(id, r, method, args.join(' | '));
    return { labId: id, frames: [{ index: 0 }], response: r, numeric: r.values.map(Number), symbolic, operationLabel, frameMs: 500, evidence: { method, args: args.join(' | '), response: r } };
  }
  if (id === 'base') {
    const args = [c.number.trim(), c.inBase, c.outBase, c.letterCase]; const r = nativeFields('radix.solve', args); if (r.status !== 0) return failedModel(id, r, 'radix.solve', args.join(' | '));
    return { labId: id, frames: [{ index: 0 }], response: r, frameMs: 500, evidence: { method: 'radix.solve', args: args.join(' | '), response: r } };
  }
  if (id === 'high') {
    const r = nativeInvoke('big.solve', c.expression); if (r.status !== 0) return { labId: id, error: r.error || r.message || '高精度表达式无法求值。', evidence: { method: 'big.solve', args: c.expression, response: r } };
    return { labId: id, frames: [{ index: 0 }], response: r, frameMs: 500, evidence: { method: 'big.solve', args: c.expression, response: r } };
  }
  return { labId: id, error: '未知实验编号', evidence: { method: '', args: '', response: null } };
}

/* ============================== readout, metrics, table ============================== */
function currentFrame() { if (!state.model || !state.model.frames) return null; return state.model.frames[clamp(state.frameIndex, 0, state.model.frames.length - 1)]; }
function hideControlError() { $('controlError').hidden = true; $('controlError').textContent = ''; }
function rebuild(reset = true) {
  hideControlError(); $('runButton').classList.remove('is-dirty');
  let model;
  try { model = buildModel(state.active); } catch (error) { model = { labId: state.active, error: '原生调用出现异常：' + (error && error.message ? error.message : String(error)), evidence: { method: 'mv_dispatch', args: '', response: null } }; }
  state.model = model; state.evidence = model.evidence || state.evidence; state.evidenceFile = LAB_META[state.active].source;
  const frames = model.frames || []; const lastIndex = Math.max(0, frames.length - 1);
  if (state.reducedMotion) { state.frameIndex = lastIndex; state.playing = false; state.elapsed = lastIndex * (model.frameMs || 500); }
  else { state.frameIndex = 0; state.elapsed = 0; state.playing = !model.error; }
  state.visualClock = 0; syncReadout(); needsDraw = true;
}
function syncReadout() {
  const model = state.model; if (!model) return; const meta = LAB_META[model.labId]; const frames = model.frames || []; const frame = currentFrame();
  const primary = $('primaryValue'); primary.classList.remove('is-error', 'is-long'); hideControlError();
  let label = '当前观测值', value = '—', sub = '', metrics = [];
  if (model.error) {
    label = '原生核心 · 输入校验'; value = '本次观测被拒绝'; sub = model.error; primary.classList.add('is-error'); metrics = [{ label: '状态', value: '未产生伪结果', accent: true }, { label: '来源', value: meta.source }];
    $('controlError').hidden = false; $('controlError').className = 'form-message is-error'; $('controlError').textContent = model.error;
  } else {
    switch (model.labId) {
      case 'pi': {
        const r = model.response || null; if (model.variant === 'circle') {
          value = formatNumber(frame.value, 9); label = '内接 ' + frame.n + ' 边形给出的 π 近似'; sub = '每条边的半圆心角由 src/pi.cpp 的 sin 计算；参考星轨取 C++ 的一百万边结果 ' + formatNumber(model.ref, 13) + '。';
          metrics = [{ label: '内接边数 n', value: String(frame.n), accent: true }, { label: 'C++ 参考值', value: formatNumber(model.ref, 13) }, { label: '参考轨道边数', value: '1,000,000' }, { label: '观测方法', value: '割圆术 / inscribed' }];
        } else {
          value = formatNumber(frame.value, 9); label = 'Leibniz 前 ' + frame.n.toLocaleString('en-US') + ' 项的 π 近似'; sub = '每多取一项，交替波形就更贴近金色参考轨道；数值只来自 C++ 的逐项累加。';
          metrics = [{ label: '当前级数项数', value: frame.n.toLocaleString('en-US'), accent: true }, { label: 'C++ 参考值', value: formatNumber(model.ref, 13) }, { label: '参考轨道边数', value: '1,000,000' }, { label: '级数行为', value: '交错收敛 · 4 × Σ' }];
        }
        break;
      }
      case 'e':
        value = formatNumber(frame.value, 11); label = '前 ' + frame.n + ' 阶 Taylor 部分和'; sub = 'C++ 先计算本阶新项 term /= ' + frame.n + '，再累加到部分和；一道光芒对应一阶贡献。';
        metrics = [{ label: '展开阶数 n', value: String(frame.n), accent: true }, { label: '本阶新项 1/n!', value: formatNumber(frame.term, 6) }, { label: '参考阶数', value: '20 阶' }, { label: 'C++ 参考 e(20)', value: formatNumber(model.ref, 13, 13) }];
        break;
      case 'integral':
        value = formatNumber(frame.value, 10); label = '中点求积 · n = ' + frame.n + ' 等分'; sub = '区间 [' + formatNumber(model.a, 7) + ', ' + formatNumber(model.b, 7) + '] 上的全部采样值均有限，定义域检查覆盖整个区间。';
        metrics = [{ label: '被积函数', value: model.fnName, accent: true }, { label: '矩形切片', value: frame.slices.length + ' 个' }, { label: '积分区间', value: '[' + formatNumber(model.a, 6) + ', ' + formatNumber(model.b, 6) + ']' }, { label: '目标精度', value: model.n + ' 等分' }];
        break;
      case 'derivative':
        value = formatNumber(model.response.value, 10); label = '中心差商 · 原点切线的斜率'; sub = model.fnName + ' 在 x = ' + formatNumber(model.response.x, 9) + ' 的数值导数，邻域 [x−h, x+h] 已通过定义域与可分辨性检查。';
        metrics = [{ label: 'f(x − h)', value: formatNumber(model.response.leftValue, 9), accent: true }, { label: 'f(x + h)', value: formatNumber(model.response.rightValue, 9), accent: true }, { label: '求导点 x', value: formatNumber(model.response.x, 10) }, { label: '步长 h', value: formatNumber(model.response.h, 8) }];
        break;
      case 'root': {
        const finalFrame = model.isLast(frame); const representative = finalFrame ? model.response.root : frame.mid;
        value = formatNumber(representative, 11); label = finalFrame ? '捕获的零点 x*' : '第 ' + frame.index + ' 次二分的中心';
        sub = finalFrame ? 'C++ 共迭代 ' + model.response.iterations + ' 次；残差和区间收缩过程均直接取自原生轨迹。' : '当前保留区间 [' + formatNumber(frame.left, 8) + ', ' + formatNumber(frame.right, 8) + ']，信标落在中点。';
        metrics = [{ label: '当前二分次数', value: finalFrame ? String(model.response.iterations) : frame.index + ' / ' + model.response.iterations, accent: true }, { label: '左端点 left', value: formatNumber(frame.left, 9) }, { label: '右端点 right', value: formatNumber(frame.right, 9) }, { label: 'f(当前中点)', value: formatNumber(frame.fmid, 7) }];
        break;
      }
      case 'extremum':
        value = formatNumber(model.response.value, 10); label = (model.response.mode === 1 ? '闭区间最小值' : '闭区间最大值'); sub = model.fnName + ' 在 [' + formatNumber(model.a, 7) + ', ' + formatNumber(model.b, 7) + '] 上的最优返回值；光点停在 C++ 返回的坐标。';
        metrics = [{ label: '最优位置 x*', value: formatNumber(model.response.x, 11), accent: true }, { label: '最优目标值', value: formatNumber(model.response.value, 11) }, { label: '寻优方向', value: model.response.mode === 1 ? '最小值 / minimum' : '最大值 / maximum' }, { label: 'C++ 求值次数', value: String(model.response.evaluations) }];
        break;
      case 'linear':
        value = 'x = (' + model.response.x.map(v => formatNumber(v, 7)).join(', ') + ')'; label = '缩放列主元 · 解向量'; sub = model.n + ' 个方程与 ' + model.n + ' 个未知数；先按行尺度选主元，再用更宽精度回代。';
        metrics = model.response.x.map((v, i) => ({ label: '分量 x' + (i + 1), value: formatNumber(v, 11), accent: i === 0 })).concat([{ label: '原生阶数 n', value: String(model.n) }, { label: '求解状态', value: '唯一 · 非奇异' }]);
        break;
      case 'quadratic': {
        const r = model.response; if (r.kind === 2) { value = formatRoot(r.re1, r.im1) + '   ·   ' + formatRoot(r.re2, r.im2); label = '两个不同实根'; sub = '判别式为正，采用符号对称的稳定 q 公式避免大小根相消。'; metrics = [{ label: '较大根 x₁', value: formatRoot(r.re1, 0), accent: true }, { label: '较小根 x₂', value: formatRoot(r.re2, 0), accent: true }]; }
        else if (r.kind === 1) { value = 'x = ' + formatNumber(r.re1, 11); label = '两个相同的实根'; sub = '抛物线与实轴相切于一点。'; metrics = [{ label: '重根 x₁ = x₂', value: formatNumber(r.re1, 11), accent: true }]; }
        else { value = formatRoot(r.re1, r.im1) + '   ·   ' + formatRoot(r.re2, r.im2); label = '一对共轭复根'; sub = '判别式为负，虚部以相反数的形式返回；光点跃入复平面的上下两半。'; metrics = [{ label: '实部 Re', value: formatNumber(r.re1, 11), accent: true }, { label: '虚部 ±Im', value: formatNumber(Math.abs(r.im1), 11), accent: true }]; }
        metrics = metrics.concat([{ label: '系数 a', value: formatNumber(r.a, 7) }, { label: '系数 b', value: formatNumber(r.b, 7) }, { label: '系数 c', value: formatNumber(r.c, 7) }]);
        break;
      }
      case 'matrix':
        value = '[ ' + model.response.values.slice(0, 2).join(', ') + ' ; ' + model.response.values.slice(2).join(', ') + ' ]'; label = model.symbolic + ' · 结果矩阵'; sub = '每个元素都在十进制高精度求和中完成并检查 64 位范围；画布上的晶格由结果矩阵线性变换而来。';
        metrics = model.response.values.map((v, i) => ({ label: 'C ' + (Math.floor(i / 2) + 1) + (i % 2 + 1), value: v, accent: i === 0 })).concat([{ label: '运算', value: model.symbolic }]);
        break;
      case 'base':
        value = model.response.value; label = '目标进制中的数字串'; sub = '从 ' + model.response.inBase + ' 进制到 ' + model.response.outBase + ' 进制 · 输入 ' + model.response.input + ' · 使用无符号幅值防止 LLONG_MIN 溢出。';
        metrics = [{ label: '输入进制', value: 'base ' + model.response.inBase, accent: true }, { label: '输出进制', value: 'base ' + model.response.outBase, accent: true }, { label: '字母风格', value: model.response.letterCase === 1 ? 'UPPER · A–Z' : 'lower · a–z' }, { label: '输出字符数', value: Array.from(model.response.value).length + ' chars' }];
        break;
      case 'high': {
        const chars = Array.from(model.response.value); value = model.response.value; label = '精确到每一位的十进制整数'; sub = '输入表达式：' + (state.labs.high.expression.length > 150 ? state.labs.high.expression.slice(0, 150) + '…' : state.labs.high.expression);
        metrics = [{ label: '十进制位数', value: String(chars.length), accent: true }, { label: '符号', value: model.response.value.startsWith('-') ? '负数 · −' : '非负 · +' }, { label: '运算域', value: '精确整数 · 无舍入' }, { label: '返回形式', value: '十进制字符串' }];
        break;
      }
      default: break;
    }
  }
  state.primary = value; state.primaryLabelText = label; state.primarySub = sub;
  $('primaryLabel').textContent = label; primary.textContent = value; if (!model.error && (String(value).length > 18 || model.labId === 'high')) primary.classList.add('is-long'); $('primarySub').textContent = sub;
  renderMetrics(metrics); state.metrics = metrics;
  const count = frames.length || 1; $('frameCounter').textContent = String(state.frameIndex + 1).padStart(2, '0') + ' / ' + String(count).padStart(2, '0'); $('timelineCaption').textContent = count > 1 ? 'NATIVE FRAMES' : 'LIVE ORBIT';
  const timeline = $('timeline'); timeline.max = String(Math.max(0, count - 1)); timeline.value = String(state.frameIndex); timeline.disabled = count <= 1 || !!model.error;
  $('prevFrame').disabled = count <= 1 || state.frameIndex <= 0; $('nextFrame').disabled = count <= 1 || state.frameIndex >= count - 1; $('togglePlay').disabled = !!model.error; $('speedToggle').disabled = !!model.error;
  const play = $('togglePlay'); play.textContent = state.playing ? 'Ⅱ' : '▶'; play.setAttribute('aria-pressed', String(state.playing)); play.setAttribute('aria-label', state.playing ? '暂停动画' : '播放动画'); play.title = state.playing ? '暂停动画（空格）' : '播放动画（空格）'; $('speedToggle').textContent = state.speed + '×'; $('speedToggle').setAttribute('aria-label', '动画倍速 ' + state.speed + ' 倍，点击切换');
  $('stageCanvas').setAttribute('aria-label', meta.title + ' 原生可视化画布。当前读数：' + label + '，' + value + '。' + sub + ' 键盘：空格播放或暂停，左右方向键逐帧，加减号调整倍速。');
  if ($('dataTable').closest('details').open) renderDataTable();
  needsDraw = true;
}
function renderMetrics(metrics) {
  const box = $('metrics'); box.textContent = '';
  for (const metric of metrics) {
    const div = document.createElement('div'); div.className = 'metric' + (metric.wide ? ' is-wide' : '') + (metric.accent ? ' is-accent' : '');
    if (!metric.hideLabel) { const small = document.createElement('small'); small.textContent = metric.label; div.append(small); }
    const strong = document.createElement('strong'); strong.textContent = metric.value; div.append(strong); box.append(div);
  }
}
function dataTableSpec() {
  const m = state.model; const fmt = (v, d = 10) => formatNumber(v, d);
  if (m.error) return { heads: ['原生校验', '回包说明'], rows: [{ index: 0, cells: ['本次观测未生成数值', m.error] }] };
  if (m.labId === 'pi' || m.labId === 'e') return { heads: m.labId === 'pi' ? ['n', 'C++ 返回近似值'] : ['n', '本阶项 1/n!', '部分和'], rows: m.frames.map((row, i) => ({ index: i, cells: m.labId === 'pi' ? [String(row.n), fmt(row.value, 13)] : [String(row.n), fmt(row.term, 8), fmt(row.value, 13)] })) };
  if (m.labId === 'integral') return { heads: ['划分数 n', 'C++ 中点积分值', '本帧矩形切片'], rows: m.frames.map((row, i) => ({ index: i, cells: [String(row.n), fmt(row.value, 13), String(row.slices.length)] })) };
  if (m.labId === 'root') return { heads: ['迭代', '左端点 left', '右端点 right', '中点 mid', 'f(mid)'], rows: m.frames.map((row, i) => ({ index: i, cells: [String(row.index), fmt(row.left, 12), fmt(row.right, 12), fmt(row.mid, 12), fmt(row.fmid, 8)] })) };
  if (m.labId === 'derivative') { const r = m.response; return { heads: ['原生字段', '返回数值'], rows: [{ index: 0, cells: ['x', fmt(r.x, 13)] }, { index: 0, cells: ['h', fmt(r.h, 10)] }, { index: 0, cells: ['f(x−h)', fmt(r.leftValue, 13)] }, { index: 0, cells: ['f(x+h)', fmt(r.rightValue, 13)] }, { index: 0, cells: ['割线斜率 / 导数', fmt(r.value, 13)] }] }; }
  if (m.labId === 'extremum') { const r = m.response; return { heads: ['原生字段', '返回数值'], rows: [{ index: 0, cells: ['x*', fmt(r.x, 15)] }, { index: 0, cells: ['极值 f(x*)', fmt(r.value, 15)] }, { index: 0, cells: ['evaluations', String(r.evaluations)] }] }; }
  if (m.labId === 'linear') return { heads: ['分量', '原生返回的解'], rows: m.response.x.map((v, i) => ({ index: 0, cells: ['x' + (i + 1), fmt(v, 15)] })) };
  if (m.labId === 'quadratic') { const r = m.response; return { heads: ['原生字段', '返回数值'], rows: [{ index: 0, cells: ['Re₁', fmt(r.re1, 15)] }, { index: 0, cells: ['Im₁', fmt(r.im1, 15)] }, { index: 0, cells: ['Re₂', fmt(r.re2, 15)] }, { index: 0, cells: ['Im₂', fmt(r.im2, 15)] }] }; }
  if (m.labId === 'matrix') return { heads: ['位置', '精确十进制字符串'], rows: m.response.values.map((v, i) => ({ index: 0, cells: ['行 ' + (Math.floor(i / 2) + 1) + ' 列 ' + (i % 2 + 1), v] })) };
  if (m.labId === 'base') { const r = m.response; return { heads: ['原生字段', '值'], rows: [{ index: 0, cells: ['input', r.input] }, { index: 0, cells: ['value', r.value] }, { index: 0, cells: ['inBase → outBase', r.inBase + ' → ' + r.outBase] }] }; }
  if (m.labId === 'high') return { heads: ['原生字段', '精确结果'], rows: [{ index: 0, cells: ['value', m.response.value] }] };
  return { heads: ['状态'], rows: [{ index: 0, cells: [m.error || '—'] }] };
}
function renderDataTable() {
  const table = $('dataTable'); const spec = dataTableSpec(); const thead = table.querySelector('thead'), tbody = table.querySelector('tbody'); thead.textContent = ''; tbody.textContent = '';
  const tr = document.createElement('tr'); spec.heads.forEach(head => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = head; tr.append(th); }); thead.append(tr);
  const current = state.frameIndex;
  spec.rows.forEach((row, i) => { const r = document.createElement('tr'); if (row.index === current || (row.index === 0 && spec.rows.length === 1)) r.className = 'is-current'; row.cells.forEach(cell => { const td = document.createElement('td'); td.textContent = cell; r.append(td); }); tbody.append(r); });
}

/* ============================== transport / animation ============================== */
function setFrame(index, pause = true) {
  if (!state.model || !state.model.frames || !state.model.frames.length) return;
  const count = state.model.frames.length; state.frameIndex = clamp(Math.round(index), 0, count - 1);
  if (pause) state.playing = false;
  if (count > 1) state.elapsed = state.frameIndex * (state.model.frameMs || 500);
  syncReadout();
}
function togglePlayback() {
  const model = state.model; if (!model || model.error) return; const frames = model.frames || [];
  if (state.playing) { state.playing = false; syncReadout(); return; }
  if (frames.length > 1 && state.frameIndex >= frames.length - 1) { state.elapsed = 0; state.frameIndex = 0; syncReadout(); }
  state.playing = true; syncReadout(); needsDraw = true;
}
function cycleSpeed() { state.speedIndex = (state.speedIndex + 1) % SPEEDS.length; state.speed = SPEEDS[state.speedIndex]; syncReadout(); }
function tick(now) {
  rafId = requestAnimationFrame(tick);
  const rawDt = (now - lastTick) / 1000; lastTick = now; if (document.hidden) return;
  const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, .06);
  if (!state.reducedMotion) { cosmosClock += dt; drawCosmos($('cosmos'), window.innerWidth, window.innerHeight, cosmosClock, true); }
  else if (cosmosNeedsDraw) { cosmosNeedsDraw = false; drawCosmos($('cosmos'), window.innerWidth, window.innerHeight, 0, false); }
  if (state.phase !== 'lab' || !state.model) return;
  if (state.playing && !state.model.error) {
    const frames = state.model.frames || []; const ms = state.model.frameMs || 500;
    if (frames.length > 1) {
      state.elapsed += dt * 1000 * state.speed;
      const index = Math.min(frames.length - 1, Math.floor(state.elapsed / ms));
      if (index !== state.frameIndex) { state.frameIndex = index; syncReadout(); }
      if (state.elapsed >= (frames.length - 1) * ms) { state.playing = false; syncReadout(); }
    }
    state.visualClock += dt * state.speed; needsDraw = true;
  }
  if (needsDraw) { needsDraw = false; drawStage(state.model, stageWidth, stageHeight, currentFrame(), state.visualClock); }
}
function resizeStage() {
  const canvas = $('stageCanvas'); const rect = canvas.getBoundingClientRect(); stageWidth = Math.max(1, Math.round(rect.width)); stageHeight = Math.max(1, Math.round(rect.height)); needsDraw = true;
}

/* ============================== identity, account integrity and write queue ============================== */
function setAuthBusy(busy, text) { state.authBusy = busy; const submit = $('authSubmit'); submit.disabled = busy; submit.classList.toggle('is-busy', busy); submit.setAttribute('aria-busy', String(busy)); $('authSubmitText').textContent = busy ? (text || '正在等待原生核心…') : (state.authMode === 'login' ? '进入天文台' : '注册观测席位'); updateAccountUi(); }
function showAuthMessage(type, text) { const box = $('authMessage'); if (!type || !text) { box.hidden = true; box.textContent = ''; box.className = 'form-message'; box.setAttribute('role', 'status'); return; } box.hidden = false; box.className = 'form-message is-' + type; box.setAttribute('role', type === 'error' ? 'alert' : 'status'); box.textContent = text; }
function syncAuthMode(mode) {
  state.authMode = mode; const login = mode === 'login'; $('loginTab').classList.toggle('is-active', login); $('registerTab').classList.toggle('is-active', !login); $('loginTab').setAttribute('aria-selected', String(login)); $('registerTab').setAttribute('aria-selected', String(!login)); $('loginTab').tabIndex = login ? 0 : -1; $('registerTab').tabIndex = login ? -1 : 0; document.querySelector('.auth-tabs').dataset.mode = mode; $('loginFields').hidden = !login; $('registerFields').hidden = login; $('authPanel').setAttribute('aria-labelledby', login ? 'loginTab' : 'registerTab'); $('demoTicket').hidden = !login; $('authSubmitText').textContent = login ? '进入天文台' : '注册观测席位';
}
function setReveal(buttonId, inputId, reveal) { const button = $(buttonId), input = $(inputId); if (!button || !input) return; input.type = reveal ? 'text' : 'password'; button.textContent = reveal ? '隐藏' : '显示'; button.setAttribute('aria-pressed', String(reveal)); button.setAttribute('aria-label', reveal ? '隐藏密码' : '显示密码'); }
function updateAccountUi() {
  const account = state.account, busy = state.authBusy;
  let label = '内置演示 · 仅本次会话', connected = false;
  if (account.mode === 'writeback') { label = '自动写回 · ' + account.name + (account.dirty ? ' · 未保存' : ''); connected = true; }
  else if (account.mode === 'readonly') { label = '只读接入 · ' + account.name + (account.hasBackup ? ' · 已导出备份' : (account.dirty ? ' · 有未保存更改' : '')); connected = true; }
  else if (account.dirty) label = '内置演示 · 本次会话已修改' + (account.hasBackup ? ' · 已导出备份' : '');
  $('accountSourceLabel').textContent = label; $('accountDot').classList.toggle('is-connected', connected);
  $('importAccounts').disabled = busy; $('exportAccounts').disabled = busy; $('resetAccounts').disabled = busy || (account.mode === 'demo' && !account.dirty && !account.hasBackup);
  $('importAccounts').textContent = account.mode === 'demo' ? '接入文件' : '更换文件';
}
async function persistSnapshotToHandle(handle, bytes) {
  if (!handle || typeof handle.createWritable !== 'function') throw new Error('当前文件句柄不支持写回');
  if (typeof handle.queryPermission === 'function') { let permission = await handle.queryPermission({ mode: 'readwrite' }); if (permission !== 'granted' && typeof handle.requestPermission === 'function') permission = await handle.requestPermission({ mode: 'readwrite' }); if (permission !== 'granted') throw new Error('未获得原文件的写入权限'); }
  const writable = await handle.createWritable();
  try { await writable.write(bytes); await writable.close(); } catch (error) { try { if (writable && typeof writable.abort === 'function') await writable.abort(); } catch (_) { /* preserve original write error */ } throw error; }
}
function readableError(error) { return error && error.message ? error.message : String(error); }

async function submitAuth(event) {
  event.preventDefault(); if (state.authBusy) return; showAuthMessage('', '');
  if (state.authMode === 'login') {
    const user = $('loginUser').value, pass = $('loginPass').value;
    if (!user) { showAuthMessage('error', '请输入观测员代号。'); $('loginUser').focus(); return; }
    if (!pass) { showAuthMessage('error', '请输入通行密钥。'); $('loginPass').focus(); return; }
    setAuthBusy(true, '正在校验星图…');
    await new Promise(resolve => setTimeout(resolve, 0));
    const response = nativeFields('auth.login', [user, pass]);
    setAuthBusy(false); if (response.status !== 0) { showAuthMessage('error', authCopy(response.status)); $('loginPass').value = ''; $('loginPass').focus(); return; }
    state.currentUser = user; $('loginPass').value = ''; showToast('星门已开启 · 欢迎回来，' + user); enterMenu(); return;
  }
  const classKey = $('regClass').value, name = $('regName').value, pass = $('regPass').value;
  if (!classKey) { showAuthMessage('error', '请输入星区口令（班级口令）。'); $('regClass').focus(); return; }
  if (!name) { showAuthMessage('error', '请输入新的观测员代号。'); $('regName').focus(); return; }
  if (!pass) { showAuthMessage('error', '请设置通行密钥。'); $('regPass').focus(); return; }
  setAuthBusy(true, '正在写入账号星图…'); await new Promise(resolve => setTimeout(resolve, 0));
  const response = nativeFields('auth.register', [classKey, name, pass]);
  if (response.status !== 0) { setAuthBusy(false); showAuthMessage('error', authCopy(response.status)); if (response.status === 6) $('regPass').focus(); return; }
  // Native registration succeeded. Snapshot bytes immediately, capture the handle locally, and serialize all persistence.
  state.account.dirty = true; state.account.hasBackup = false;
  let persistenceError = '';
  if (state.account.mode === 'writeback') {
    const capturedHandle = state.account.handle; const capturedBytes = getMemoryAccounts();
    try { await persistSnapshotToHandle(capturedHandle, capturedBytes); state.account.dirty = false; }
    catch (error) { state.account.mode = 'readonly'; state.account.handle = null; persistenceError = readableError(error); }
  }
  const mode = state.account.mode;
  setAuthBusy(false); syncAuthMode('login'); $('loginUser').value = name; $('loginPass').value = ''; $('regPass').value = ''; $('regClass').value = ''; $('regPass').type = 'password'; setReveal('toggleRegPassword', 'regPass', false); updateAccountUi();
  if (persistenceError) { showAuthMessage('error', '新账号已在本会话中创建，但写回原文件失败：' + persistenceError + '。已切换为只读以防覆盖，请立即“导出备份”，随后可用新身份登录。'); $('exportAccounts').focus(); }
  else if (mode === 'writeback') { showAuthMessage('success', '注册成功，已安全写回原文件。请使用新身份登录。'); $('loginPass').focus(); }
  else if (mode === 'readonly') { showAuthMessage('notice', '注册成功。当前是只读接入，新账号仅保存在本次会话，请导出备份以免刷新后丢失。'); $('loginPass').focus(); }
  else { showAuthMessage('notice', '注册成功。内置演示星图中的更改只在本次会话保留；导出备份可带走它，刷新页面将回到示例星图。'); $('loginPass').focus(); }
  showToast(persistenceError ? '账号已创建，但原文件写回失败' : '新观测员已加入账号星图');
}

async function importFromFile(file) {
  if (!file) return;
  let candidate;
  try { if (file.size > MAX_ACCOUNT_FILE_BYTES) throw new Error('账号文件超过 2 MB 上限，已保持原账号星图不变。'); candidate = normalizeAccountBytes(new Uint8Array(await file.arrayBuffer())); }
  catch (error) { showAuthMessage('error', '接入失败：' + readableError(error)); return; }
  const validation = tryLoadCandidate(candidate); if (!validation.ok) { showAuthMessage('error', '接入失败：' + validation.message + ' 原账号星图保持不变。'); return; }
  state.account = { mode: 'readonly', name: file.name || 'accounts.txt', handle: null, dirty: false, hasBackup: false }; clearSensitiveForm(); updateAccountUi();
  $('regClass').value = ''; showAuthMessage('success', '已只读接入 ' + state.account.name + '，共 ' + validation.response.count + ' 个观测员身份。注册产生的新账号仅保存在本次会话，请导出备份。'); showToast('本地账号星图已接入（只读）');
}
async function chooseAccountFile() {
  if (state.authBusy) return; showAuthMessage('', '');
  if (typeof window.showOpenFilePicker !== 'function') { $('accountFileInput').value = ''; $('accountFileInput').click(); return; }
  let handle;
  try { const handles = await window.showOpenFilePicker({ multiple: false, types: [{ description: '文本账号星图', accept: { 'text/plain': ['.txt'] } }] }); handle = handles[0]; }
  catch (error) { if (error && error.name === 'AbortError') return; if (error && (error.name === 'SecurityError' || error.name === 'NotSupportedError')) { $('accountFileInput').value = ''; $('accountFileInput').click(); return; } showAuthMessage('error', '无法打开文件选择器：' + readableError(error) + '。原账号星图保持不变。'); return; }
  if (!handle) return;
  let candidate;
  try { const file = await handle.getFile(); if (file.size > MAX_ACCOUNT_FILE_BYTES) throw new Error('账号文件超过 2 MB 上限，已保持原账号星图不变。'); candidate = normalizeAccountBytes(new Uint8Array(await file.arrayBuffer())); }
  catch (error) { showAuthMessage('error', '读取失败：' + readableError(error) + ' 原账号星图保持不变。'); return; }
  const validation = tryLoadCandidate(candidate); if (!validation.ok) { showAuthMessage('error', '接入失败：' + validation.message + ' 原账号星图保持不变。'); return; }
  state.account = { mode: 'writeback', name: handle.name || 'accounts.txt', handle, dirty: false, hasBackup: false }; clearSensitiveForm(); updateAccountUi();
  showAuthMessage('success', '已接入 ' + state.account.name + '，共 ' + validation.response.count + ' 个观测员身份。新注册会在获得权限后写回原文件；写入前仍可导出备份。'); showToast('本地账号星图已接入（可写回）');
}
function exportAccounts() {
  if (state.authBusy) return; try {
    const bytes = getMemoryAccounts(); const blob = new Blob([bytes], { type: 'text/plain;charset=utf-8' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'accounts-utf8.txt'; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
    state.account.hasBackup = true; updateAccountUi(); showToast('已导出当前会话的 UTF-8 / LF 账号备份'); showAuthMessage('notice', '备份已生成：accounts-utf8.txt。它包含当前会话的全部账号（含本次修改），请妥善保存在本机。');
  } catch (error) { showAuthMessage('error', '导出失败：' + readableError(error)); }
}
function askConfirm(text) { return new Promise(resolve => { const dialog = $('confirmDialog'); $('confirmText').textContent = text; $('confirmAccept').onclick = () => { dialog.close(); resolve(true); }; $('confirmCancel').onclick = () => { dialog.close(); resolve(false); }; dialog.addEventListener('cancel', () => resolve(false), { once: true }); dialog.showModal(); }); }
async function resetAccounts() {
  if (state.authBusy) return; showAuthMessage('', '');
  if (state.account.dirty && !state.account.hasBackup) { const ok = await askConfirm('当前星图中有尚未导出的本次会话更改。恢复演示会丢弃这些新账号与修改，且无法撤销。确定要继续吗？'); if (!ok) return; }
  try { writeMemoryAccounts(state.demoSnapshot); const reloaded = nativeInvoke('auth.reload'); if (reloaded.status !== 0) throw new Error(reloaded.message || '恢复失败'); }
  catch (error) { showAuthMessage('error', '恢复演示星图失败：' + readableError(error) + '。原会话数据仍保留。'); return; }
  state.account = { mode: 'demo', name: '内置演示', handle: null, dirty: false, hasBackup: false }; clearSensitiveForm(); updateAccountUi(); showAuthMessage('success', '已恢复内置演示星图：仅含可公开的示例假数据。'); showToast('演示星图已恢复');
}

/* ============================== inspector, static events and lifecycle ============================== */
function openInspector() {
  const info = state.info || {}, evidence = state.evidence || {}; fillFingerprint(); $('evidenceRequest').textContent = (evidence.method || 'info') + (evidence.args ? '  ' + evidence.args : ''); $('evidenceResponse').textContent = evidence.response ? JSON.stringify(evidence.response, null, 2) : '尚无可展示的原生回包'; $('evidenceFile').textContent = 'SOURCE · ' + (state.evidenceFile || 'src/pi.cpp'); $('inspectorDialog').showModal();
}
async function copyEvidenceText() {
  const text = $('evidenceRequest').textContent + '\n' + $('evidenceResponse').textContent;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); showToast('原生回包已复制'); return; } } catch (_) { /* fall through to selection fallback */ }
  const area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0'; document.body.append(area); area.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) { ok = false; } area.remove(); showToast(ok ? '原生回包已复制' : '浏览器未允许复制，可在证据面板中手动选择文本');
}
function wireStaticEvents() {
  $('loginTab').addEventListener('click', () => { if (state.authBusy) return; syncAuthMode('login'); showAuthMessage('', ''); });
  $('registerTab').addEventListener('click', () => { if (state.authBusy) return; syncAuthMode('register'); showAuthMessage('', ''); });
  document.querySelector('.auth-tabs').addEventListener('keydown', event => { if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return; event.preventDefault(); if (state.authBusy) return; const next = state.authMode === 'login' ? 'register' : 'login'; syncAuthMode(next); showAuthMessage('', ''); (next === 'login' ? $('loginTab') : $('registerTab')).focus(); });
  $('togglePassword').addEventListener('click', () => setReveal('togglePassword', 'loginPass', $('loginPass').type === 'password'));
  $('toggleRegPassword').addEventListener('click', () => setReveal('toggleRegPassword', 'regPass', $('regPass').type === 'password'));
  $('fillDemo').addEventListener('click', () => { if (state.authBusy) return; syncAuthMode('login'); showAuthMessage('', ''); $('loginUser').value = 'student01'; $('loginPass').type = 'password'; $('loginPass').value = '202620262026'; setReveal('togglePassword', 'loginPass', false); $('loginPass').focus(); });
  $('authForm').addEventListener('submit', submitAuth);
  $('importAccounts').addEventListener('click', chooseAccountFile); $('exportAccounts').addEventListener('click', exportAccounts); $('resetAccounts').addEventListener('click', resetAccounts);
  $('accountFileInput').addEventListener('change', event => { const file = event.target.files && event.target.files[0]; event.target.value = ''; if (file) importFromFile(file); });
  $('sectorGrid').addEventListener('click', event => { const button = event.target.closest('[data-lab]'); if (button) selectLab(button.dataset.lab); });
  $('railNav').addEventListener('click', event => { const button = event.target.closest('[data-lab]'); if (button) selectLab(button.dataset.lab); });
  $('backToMenu').addEventListener('click', () => { if (state.authBusy) return; state.playing = false; closeMobileRail(); enterMenu(); });
  $('logoutFromMenu').addEventListener('click', logout); $('logoutFromLab').addEventListener('click', logout);
  $('mobileRailToggle').addEventListener('click', () => { const open = $('railNav').classList.toggle('is-open'); $('mobileRailToggle').setAttribute('aria-expanded', String(open)); });
  $('openInspector').addEventListener('click', openInspector); $('copyEvidence').addEventListener('click', copyEvidenceText);
  $('labForm').addEventListener('submit', event => { event.preventDefault(); collectControls(); rebuild(true); });
  $('controls').addEventListener('input', onControlsInput); $('controls').addEventListener('change', onControlsChange); $('controls').addEventListener('click', onControlsClick);
  $('togglePlay').addEventListener('click', togglePlayback); $('prevFrame').addEventListener('click', () => setFrame(state.frameIndex - 1, true)); $('nextFrame').addEventListener('click', () => setFrame(state.frameIndex + 1, true)); $('speedToggle').addEventListener('click', cycleSpeed);
  $('timeline').addEventListener('input', event => setFrame(Number(event.target.value), true));
  $('dataTable').closest('details').addEventListener('toggle', () => { if ($('dataTable').closest('details').open) renderDataTable(); });
  $('stageCanvas').addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Spacebar') { event.preventDefault(); togglePlayback(); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); setFrame(state.frameIndex - 1, true); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); setFrame(state.frameIndex + 1, true); }
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); cycleSpeed(); }
  });
  window.addEventListener('keydown', event => { if (event.key !== 'Escape' || state.phase !== 'lab' || document.querySelector('dialog[open]')) return; if ($('railNav').classList.contains('is-open')) { closeMobileRail(); $('mobileRailToggle').focus(); } else { state.playing = false; enterMenu(); $('backToMenu').focus(); } });
  window.addEventListener('resize', () => { cosmosNeedsDraw = true; if (resizeQueued) return; resizeQueued = true; requestAnimationFrame(() => { resizeQueued = false; if (state.phase === 'lab') resizeStage(); cosmosNeedsDraw = true; }); });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (state.phase === 'lab') resizeStage(); }).observe(document.querySelector('.observatory-panel'));
  const onMotionPreference = event => { state.reducedMotion = event.matches; if (event.matches) { state.playing = false; if (state.phase === 'lab' && state.model && state.model.frames && state.model.frames.length > 1) { state.frameIndex = state.model.frames.length - 1; state.elapsed = (state.model.frames.length - 1) * (state.model.frameMs || 500); syncReadout(); } cosmosNeedsDraw = true; needsDraw = true; } };
  if (typeof mediaReduced.addEventListener === 'function') mediaReduced.addEventListener('change', onMotionPreference); else if (typeof mediaReduced.addListener === 'function') mediaReduced.addListener(onMotionPreference);
  document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });
}
boot();
