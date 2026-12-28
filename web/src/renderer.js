/* ---- renderer.js · cinematic deep-space canvases. Every numerical curve point, root,
   bracket, matrix entry and digit string drawn here comes from the native C++ result. ---- */
const TAU = Math.PI * 2;

function rgba(rgb, alpha) { return 'rgba(' + rgb + ',' + alpha + ')'; }
function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
function mix(a, b, t) { return a + (b - a) * t; }

function drawBackdrop(ctx, w, h, rgb) {
  const halo = ctx.createRadialGradient(w * .5, h * .49, 0, w * .5, h * .49, Math.max(w, h) * .6);
  halo.addColorStop(0, rgba(rgb, .075));
  halo.addColorStop(.52, rgba(rgb, .025));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
}

function drawStars(ctx, w, h, clock, rgb, count = 44) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = ((i * 197.31 + 83.17) % 1000) / 1000 * w;
    const y = ((i * 317.73 + 41.29) % 1000) / 1000 * h;
    const phase = clock * (.35 + (i % 7) * .08) + i * 1.71;
    const alpha = .10 + .26 * (0.5 + 0.5 * Math.sin(phase));
    const radius = i % 11 === 0 ? 1.5 : (i % 3 === 0 ? 1 : .65);
    ctx.fillStyle = i % 4 === 0 ? rgba(rgb, alpha) : 'rgba(214,233,255,' + alpha + ')';
    ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawTitleTag(ctx, text, x, y, color = '#b7d2ed') {
  ctx.save();
  ctx.font = '500 10px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  // Decorative canvas labels never run past the right edge of narrow stages.
  let label = String(text);
  const transform = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scaleX = transform && transform.a ? transform.a : 1;
  const available = ctx.canvas.width / scaleX - x - 16;
  if (available > 40 && ctx.measureText(label).width > available) {
    while (label.length > 1 && ctx.measureText(label + '…').width > available) label = label.slice(0, -1);
    label = label.replace(/[\s/·—-]+$/, '') + '…';
  }
  ctx.fillText(label, x, y);
  ctx.restore();
}

function glowLine(ctx, x1, y1, x2, y2, color, width, blur) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}

function drawErrorBackdrop(ctx, w, h, message) {
  const cx = w * .5, cy = h * .48, r = Math.min(w, h) * .18;
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.1);
  halo.addColorStop(0, 'rgba(255,140,150,.13)'); halo.addColorStop(.55, 'rgba(255,130,150,.035)'); halo.addColorStop(1, 'rgba(255,130,150,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.strokeStyle = 'rgba(255,164,174,.52)'; ctx.lineWidth = 1.5; ctx.shadowColor = 'rgba(255,130,150,.65)'; ctx.shadowBlur = 16;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 6; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * .55, 0, TAU); ctx.strokeStyle = 'rgba(255,164,174,.22)'; ctx.stroke();
  ctx.font = '400 ' + Math.round(r * .48) + 'px "Newsreader", Georgia, serif'; ctx.fillStyle = '#ffd4d8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', cx, cy + 2);
  ctx.restore();
  ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#ffc6cb'; ctx.font = '600 14px "Manrope","Microsoft YaHei UI",sans-serif';
  const maxWidth = Math.min(w * .72, 520); const words = String(message || '无法计算').replace(/\n/g, ' ');
  drawWrappedText(ctx, words, cx, cy + r + 48, maxWidth, 23);
  ctx.restore();
}

function drawWrappedText(ctx, text, cx, y, maxWidth, lineHeight) {
  let line = ''; let row = 0;
  for (const char of Array.from(text)) {
    if (ctx.measureText(line + char).width > maxWidth && line) { ctx.fillText(line, cx, y + row * lineHeight); line = char; row += 1; }
    else line += char;
  }
  if (line) ctx.fillText(line, cx, y + row * lineHeight);
}

function plotBox(w, h) {
  // Narrow layouts place the readout and transport below the plot inside the same card.
  if (w < 560) return { left: w * .115, right: w * .885, top: Math.max(151, h * .25), bottom: Math.max(310, Math.min(h - 215, h * .645)) };
  return { left: w * .115, right: w * .885, top: Math.max(151, h * .255), bottom: Math.min(h - 165, h * .765) };
}

function drawCartesianGrid(ctx, box, xmin, xmax, ymin, ymax, rgb) {
  ctx.save();
  ctx.lineWidth = 1;
  for (let i = 0; i <= 6; i++) {
    const x = mix(box.left, box.right, i / 6), y = mix(box.bottom, box.top, i / 6);
    ctx.strokeStyle = rgba(rgb, i === 0 || i === 6 ? .14 : .075);
    ctx.beginPath(); ctx.moveTo(x, box.top); ctx.lineTo(x, box.bottom); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(box.left, y); ctx.lineTo(box.right, y); ctx.stroke();
  }
  if (ymin < 0 && ymax > 0) {
    const y0 = mix(box.bottom, box.top, (0 - ymin) / (ymax - ymin));
    ctx.strokeStyle = rgba(rgb, .34); ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(box.left, y0); ctx.lineTo(box.right, y0); ctx.stroke();
  }
  ctx.restore();
}

function drawPi(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.pi;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb);
  const cx = w * .5, cy = Math.max(240, h * .5 - 5);
  const radius = Math.min(w * .28, Math.max(112, (h - 260) * .365));
  if (model.variant === 'circle') {
    ctx.save();
    // observatory bezel & faint concentric star-chart rings
    for (let j = 0; j < 3; j++) {
      ctx.strokeStyle = rgba(meta.rgb, .10 - j * .018); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, radius * (1.22 + j * .115), 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,220,170,.10)'; ctx.setLineDash([2, 8]);
    ctx.beginPath(); ctx.arc(cx, cy, radius * 1.49, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    const n = frame.n;
    const rotation = -Math.PI / 2 + clock * .055;
    // full stellar reference circumference, from the C++ million-side reference
    const halo = ctx.createRadialGradient(cx, cy, radius * .2, cx, cy, radius * 1.16);
    halo.addColorStop(0, rgba(meta.rgb, .07)); halo.addColorStop(.72, rgba(meta.rgb, .045)); halo.addColorStop(1, rgba(meta.rgb, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, radius * 1.16, 0, TAU); ctx.fill();
    glowLine(ctx, cx - radius * 1.1, cy, cx + radius * 1.1, cy, rgba(meta.rgb, .10), 1, 0);
    ctx.save(); ctx.strokeStyle = rgba(meta.rgb, .52); ctx.lineWidth = 1.8; ctx.shadowColor = rgba(meta.rgb, .9); ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.stroke(); ctx.restore();
    const polygon = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    polygon.addColorStop(0, rgba(meta.rgb, .17)); polygon.addColorStop(.58, rgba(meta.rgb, .045)); polygon.addColorStop(1, rgba(meta.rgb, .015));
    ctx.beginPath();
    if (n <= 768) {
      for (let i = 0; i < n; i++) { const a = rotation + i * TAU / n; const px = cx + Math.cos(a) * radius, py = cy + Math.sin(a) * radius; if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath();
    } else { ctx.arc(cx, cy, radius, 0, TAU); }
    ctx.fillStyle = polygon; ctx.fill();
    ctx.save(); ctx.strokeStyle = meta.accent2; ctx.lineWidth = n > 90 ? 2.1 : 1.8; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 18; ctx.stroke(); ctx.restore();
    // radial spokes: every vertex for small n, sampled on same polygon for larger n
    const spokeCount = Math.min(n, 48);
    ctx.save(); ctx.lineWidth = 1;
    for (let i = 0; i < spokeCount; i++) {
      const idx = n <= 48 ? i : Math.round(i * n / spokeCount) % n;
      const a = rotation + idx * TAU / n;
      const px = cx + Math.cos(a) * radius, py = cy + Math.sin(a) * radius;
      const grad = ctx.createLinearGradient(cx, cy, px, py);
      grad.addColorStop(0, rgba(meta.rgb, .02)); grad.addColorStop(.72, rgba(meta.rgb, .18)); grad.addColorStop(1, rgba(meta.accent2 === '#ffd38f' ? '255,211,143' : '255,211,143', .66));
      ctx.strokeStyle = grad; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
      if (n <= 64) { ctx.fillStyle = '#fff3d7'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(px, py, n <= 12 ? 3 : 2, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; }
    }
    ctx.restore();
    // rotating reflected beacon light inside the polygon
    const sweep = rotation + 1.05;
    const bx = cx + Math.cos(sweep) * radius * .78, by = cy + Math.sin(sweep) * radius * .78;
    const beam = ctx.createRadialGradient(bx, by, 0, bx, by, radius * .55);
    beam.addColorStop(0, rgba('255,238,201', .32)); beam.addColorStop(.4, rgba(meta.rgb, .09)); beam.addColorStop(1, rgba(meta.rgb, 0));
    ctx.fillStyle = beam; ctx.beginPath(); ctx.arc(bx, by, radius * .55, 0, TAU); ctx.fill();
    const corePulse = .5 + .5 * Math.sin(clock * 1.8);
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * (.34 + corePulse * .04));
    core.addColorStop(0, 'rgba(255,247,223,.93)'); core.addColorStop(.16, rgba('255,215,156', .78)); core.addColorStop(.42, rgba(meta.rgb, .34)); core.addColorStop(1, rgba(meta.rgb, 0));
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, radius * .45, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff7e7'; ctx.beginPath(); ctx.arc(cx, cy, 3.1, 0, TAU); ctx.fill();
    ctx.restore();
    drawTitleTag(ctx, 'INSCRIBED POLYGON  /  n = ' + n + '  /  ' + (model.letterCaseLabel || 'UNIT RADIUS'), Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .86));
  } else {
    const frames = model.frames, idx = model.frames.indexOf(frame);
    const box = { left: w * .125, right: w * .875, top: Math.max(173, h * .285), bottom: Math.min(h - 182, h * .69) };
    const vals = frames.map(f => f.value), ref = model.ref;
    let minV = Math.min(...vals, ref), maxV = Math.max(...vals, ref); const pad = Math.max(.06, (maxV - minV) * .16); minV -= pad; maxV += pad;
    const mapY = v => mix(box.bottom, box.top, (v - minV) / (maxV - minV));
    const mapX = i => mix(box.left, box.right, frames.length <= 1 ? 1 : i / (frames.length - 1));
    ctx.save();
    // horizontal observatory lens rails
    for (let j = 0; j <= 5; j++) { const y = mix(box.top, box.bottom, j / 5); ctx.strokeStyle = rgba(meta.rgb, j === 0 ? .14 : .075); ctx.beginPath(); ctx.moveTo(box.left, y); ctx.lineTo(box.right, y); ctx.stroke(); }
    const refY = mapY(ref);
    const refGlow = ctx.createLinearGradient(box.left, 0, box.right, 0);
    refGlow.addColorStop(0, rgba('255,211,143', 0)); refGlow.addColorStop(.2, rgba('255,211,143', .5)); refGlow.addColorStop(.8, rgba('255,211,143', .5)); refGlow.addColorStop(1, rgba('255,211,143', 0));
    ctx.strokeStyle = refGlow; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(box.left, refY); ctx.lineTo(box.right, refY); ctx.stroke();
    ctx.fillStyle = '#ffe0a6'; ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('TRUE ORBIT · ' + formatNumber(ref, 11), box.right, refY - 7);
    // alternating error lobes: a luminous wave folding onto the reference orbit
    const upper = [], lower = [];
    frames.forEach((f, i) => { const x = mapX(i); (f.value >= ref ? upper : lower).push({ x, y: mapY(f.value), f }); });
    const drawOrbit = (list, color) => {
      for (let k = 0; k + 1 < list.length; k++) {
        const a = list[k], b = list[k + 1]; const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y); grad.addColorStop(0, color(a, b)); grad.addColorStop(1, color(b, a)); ctx.strokeStyle = grad; ctx.lineWidth = 1.55; ctx.shadowColor = meta.rgb; ctx.shadowBlur = 11; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    };
    ctx.save();
    drawOrbit(upper, (p, q) => rgba('105,230,255', .26 + .48 * ((p.f.n + q.f.n) > model.maxTerms * .05 ? .72 : .28)));
    drawOrbit(lower, () => rgba('255,190,213', .52));
    ctx.restore();
    frames.forEach((f, i) => {
      const x = mapX(i), y = mapY(f.value); const past = i < idx; const current = i === idx;
      const alpha = current ? 1 : (past ? .55 : .22);
      const dotColor = current ? '#fff3d6' : (i % 2 ? meta.accent2 : meta.rgb);
      if (current || i === frames.length - 1) { ctx.save(); ctx.fillStyle = rgba('255,209,143', .1); ctx.beginPath(); ctx.arc(x, y, current ? 15 : 10, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = dotColor; ctx.shadowColor = dotColor; ctx.shadowBlur = current ? 24 : 10; ctx.beginPath(); ctx.arc(x, y, current ? 4.4 : (i === frames.length - 1 ? 3.5 : 2.3), 0, TAU); ctx.fill(); ctx.restore();
      if (current) {
        ctx.save(); ctx.strokeStyle = rgba('255,225,175', .26); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, mapY(ref)); ctx.stroke();
        ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(x, mapY(ref), 2.2, 0, TAU); ctx.fill(); ctx.restore();
      }
    });
    ctx.fillStyle = rgba(meta.rgb, .78); ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'left'; ctx.fillText('TERM 1 → ' + frames[frames.length - 1].n.toLocaleString('en-US'), box.left, box.bottom + 22);
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(178,205,235,.6)'; ctx.fillText('alternating partial sums folding onto π', box.right, box.bottom + 22);
    ctx.restore();
  }
}

function drawE(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.e;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb);
  const cx = w * .5, cy = Math.max(240, h * .5 - 5), radius = Math.min(w * .255, Math.max(112, (h - 270) * .35));
  const frames = model.frames; const currentIndex = frames.indexOf(frame);
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.25); halo.addColorStop(0, 'rgba(255,228,174,.26)'); halo.addColorStop(.2, rgba(meta.rgb, .17)); halo.addColorStop(.62, rgba(meta.rgb, .045)); halo.addColorStop(1, rgba(meta.rgb, 0));
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, radius * 1.25, 0, TAU); ctx.fill();
  for (let j = 0; j < 4; j++) { ctx.strokeStyle = rgba(meta.rgb, .10 - j * .018); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, radius * (.48 + j * .19), 0, TAU); ctx.stroke(); }
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(clock * .055 - .6);
  // radial factorial staircase: bar length encodes C++ term magnitude on a log scale
  for (let j = 0; j < frames.length; j++) {
    const f = frames[j]; const active = j === currentIndex; const completed = j <= currentIndex;
    const angle = j * 2.399963229728653; const level = clamp(1 + Math.log10(Math.max(f.term, 1e-30)) / 20, .09, 1);
    const inner = radius * .25; const length = radius * (.30 + .46 * level) * (active ? 1.07 : 1);
    const x1 = Math.cos(angle) * inner, y1 = Math.sin(angle) * inner; const x2 = Math.cos(angle) * (inner + length), y2 = Math.sin(angle) * (inner + length);
    ctx.save(); ctx.globalAlpha = completed ? 1 : .25;
    ctx.strokeStyle = active ? '#fff5dc' : (completed ? 'rgba(255,211,143,.74)' : rgba(meta.rgb, .25));
    ctx.lineWidth = active ? 3.2 : 1.45; ctx.lineCap = 'round'; ctx.shadowColor = active ? '#ffd38f' : meta.accent2; ctx.shadowBlur = active ? 25 : (completed ? 10 : 0);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (completed) { ctx.fillStyle = active ? '#fff8e9' : meta.accent2; ctx.shadowBlur = active ? 20 : 7; ctx.beginPath(); ctx.arc(x2, y2, active ? 4.2 : 2.3, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  // connect the current partial sum's stars only with real C++ frame positions
  ctx.restore();
  const pulse = .5 + .5 * Math.sin(clock * 1.75);
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * .45);
  core.addColorStop(0, 'rgba(255,244,218,.97)'); core.addColorStop(.17, rgba(meta.rgb, .86)); core.addColorStop(.44, rgba('255,160,180', .17)); core.addColorStop(1, rgba(meta.rgb, 0));
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, radius * .4 + pulse * 3, 0, TAU); ctx.fill();
  ctx.font = '500 ' + Math.round(radius * .37) + 'px "Newsreader",Georgia,serif'; ctx.fillStyle = '#fff6e2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = '#ffd38f'; ctx.shadowBlur = 24; ctx.fillText('e', cx, cy + 2); ctx.shadowBlur = 0;
  ctx.restore();
  drawTitleTag(ctx, 'FACTORIAL BLOOM  /  n = ' + frame.n + '  /  term = ' + formatNumber(frame.term, 5), Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
  drawTitleTag(ctx, 'each spoke: C++ e_series_at(n).term', Math.max(24, w * .06), Math.max(164, h * .232), 'rgba(166,196,225,.58)');
}

function drawIntegral(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.integral;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 30);
  const box = plotBox(w, h); const { a, b } = model; const rangeX = b - a;
  const vals = model.curve.map(p => p.y).concat(frame.slices.map(s => s.value), [0]).filter(v => v !== null && Number.isFinite(v));
  let ymin = Math.min(...vals), ymax = Math.max(...vals);
  if (ymax === ymin) { ymax += 1; ymin -= 1; }
  const padY = (ymax - ymin) * .14; ymin -= padY; ymax += padY;
  const mapX = x => mix(box.left, box.right, (x - a) / rangeX);
  const mapY = y => mix(box.bottom, box.top, (y - ymin) / (ymax - ymin));
  drawCartesianGrid(ctx, box, a, b, ymin, ymax, meta.rgb);
  const baseline = mapY(0);
  ctx.save();
  // glowing area fill under the sampled original function curve
  const grad = ctx.createLinearGradient(0, box.top, 0, box.bottom); grad.addColorStop(0, rgba(meta.rgb, .17)); grad.addColorStop(.68, rgba(meta.rgb, .035)); grad.addColorStop(1, rgba(meta.rgb, 0));
  ctx.beginPath(); let started = false;
  model.curve.forEach((p, i) => { if (p.y === null || !Number.isFinite(p.y)) { started = false; return; } const x = mapX(p.x), y = clamp(mapY(p.y), box.top - 2, box.bottom + 2); if (!started) { ctx.moveTo(x, baseline); ctx.lineTo(x, y); started = true; } else ctx.lineTo(x, y); });
  ctx.lineTo(mapX(model.curve[model.curve.length - 1].x), baseline); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  // Riemann midpoint slices: width, centre and height all returned by src/def_int.cpp
  frame.slices.forEach((slice, index) => {
    const x0 = mapX(slice.x - slice.width / 2), x1 = mapX(slice.x + slice.width / 2), y = clamp(mapY(slice.value), box.top - 2, box.bottom + 2);
    const top = Math.min(y, baseline), height = Math.max(1, Math.abs(baseline - y));
    const latest = index === frame.slices.length - 1;
    const fill = ctx.createLinearGradient(0, top, 0, top + height); fill.addColorStop(0, rgba(meta.rgb, latest ? .34 : .19)); fill.addColorStop(1, rgba(meta.rgb, .035));
    ctx.fillStyle = fill; ctx.fillRect(x0 + .45, top, Math.max(.8, x1 - x0 - .9), height);
    ctx.strokeStyle = rgba(latest ? '255,231,170' : meta.rgb, latest ? .92 : .58); ctx.lineWidth = latest ? 1.35 : 1; ctx.strokeRect(x0 + .45, top, Math.max(.8, x1 - x0 - .9), height);
  });
  ctx.save(); ctx.strokeStyle = '#fff0cd'; ctx.lineWidth = 2.25; ctx.lineJoin = 'round'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 16; ctx.beginPath(); let pen = false;
  model.curve.forEach(p => { if (p.y === null || !Number.isFinite(p.y)) { pen = false; return; } const x = mapX(p.x), y = mapY(p.y); if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y); }); ctx.stroke(); ctx.restore();
  ctx.restore();
  drawTitleTag(ctx, 'MIDPOINT QUADRATURE  /  partitions n = ' + frame.n + '  /  ' + model.fnName, Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .9));
  ctx.save(); ctx.fillStyle = 'rgba(178,209,232,.7)'; ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'center'; ctx.fillText('a = ' + formatNumber(a, 6), box.left, box.bottom + 21); ctx.fillText('b = ' + formatNumber(b, 6), box.right, box.bottom + 21); ctx.restore();
}

function drawDerivative(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.derivative;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 28);
  const r = model.response; const box = plotBox(w, h);
  const half = model.windowHalf; const xmin = r.x - half, xmax = r.x + half;
  const coords = model.curve.map(p => p.y).concat([r.leftValue, r.rightValue, model.centerValue]).filter(Number.isFinite);
  let ymin = Math.min(...coords), ymax = Math.max(...coords, r.leftValue, r.rightValue);
  if (ymax === ymin) { ymax += 1; ymin -= 1; } const pad = (ymax - ymin) * .18; ymin -= pad; ymax += pad;
  const mapX = x => mix(box.left, box.right, (x - xmin) / (xmax - xmin)), mapY = y => mix(box.bottom, box.top, (y - ymin) / (ymax - ymin));
  drawCartesianGrid(ctx, box, xmin, xmax, ymin, ymax, meta.rgb);
  ctx.save(); ctx.beginPath(); ctx.rect(box.left, box.top - 15, box.right - box.left, box.bottom - box.top + 30); ctx.clip();
  // tangent first, computed from returned derivative slope and C++ f(x) sample
  const tangentLeft = { x: xmin, y: model.centerValue + r.value * (xmin - r.x) }, tangentRight = { x: xmax, y: model.centerValue + r.value * (xmax - r.x) };
  glowLine(ctx, mapX(tangentLeft.x), mapY(tangentLeft.y), mapX(tangentRight.x), mapY(tangentRight.y), rgba('255,220,152', .33), 1.05, 7);
  // secant through C++ f(x-h), f(x+h)
  glowLine(ctx, mapX(r.leftPoint), mapY(r.leftValue), mapX(r.rightPoint), mapY(r.rightValue), meta.accent2, 2.25, 16);
  // original function sampled through native eval
  ctx.save(); ctx.strokeStyle = '#fff0f5'; ctx.lineWidth = 2.35; ctx.lineJoin = 'round'; ctx.shadowColor = meta.rgb; ctx.shadowBlur = 17; ctx.beginPath(); let started = false;
  model.curve.forEach(p => { if (p.y === null || !Number.isFinite(p.y)) { started = false; return; } const x = mapX(p.x), y = mapY(p.y); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }); ctx.stroke(); ctx.restore();
  // travelling photon along tangent
  const travel = .5 + .5 * Math.sin(clock * 1.35); const tx = mix(r.x - half * .62, r.x + half * .62, travel), ty = model.centerValue + r.value * (tx - r.x);
  ctx.fillStyle = '#ffefcb'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 19; ctx.beginPath(); ctx.arc(mapX(tx), mapY(ty), 3.3, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  // secant endpoints and horizontal/vertical deltas
  [ [r.leftPoint, r.leftValue, meta.rgb], [r.rightPoint, r.rightValue, meta.accent2] ].forEach(([px, py, color]) => {
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(mapX(px), mapY(py), 4.5, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(color === meta.accent2 ? '255,211,110' : meta.rgb, .34); ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(mapX(px), mapY(py)); ctx.lineTo(mapX(px), mapY(model.centerValue)); ctx.lineTo(mapX(r.x), mapY(model.centerValue)); ctx.stroke(); ctx.setLineDash([]);
  });
  const pulse = .5 + .5 * Math.sin(clock * 2); ctx.fillStyle = '#fff6e7'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 22; ctx.beginPath(); ctx.arc(mapX(r.x), mapY(model.centerValue), 3.2 + pulse * .8, 0, TAU); ctx.fill();
  ctx.restore();
  drawTitleTag(ctx, 'CENTRAL DIFFERENCE  /  ' + model.fnName + '  /  x = ' + formatNumber(r.x, 7) + '  /  h = ' + formatNumber(r.h, 5), Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
  ctx.save(); ctx.fillStyle = 'rgba(199,218,240,.68)'; ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'center'; ctx.fillText('x − h', mapX(r.leftPoint), box.bottom + 22); ctx.fillText('x + h', mapX(r.rightPoint), box.bottom + 22); ctx.restore();
}

function drawRoot(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.root;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 27);
  const box = plotBox(w, h); const { a, b } = model; const padX = (b - a) * .12; const xmin = a - padX, xmax = b + padX;
  const vals = model.curve.map(p => p.y).filter(v => v !== null && Number.isFinite(v)); vals.push(frame.fmid, 0);
  let ymin = Math.min(...vals), ymax = Math.max(...vals); if (ymax === ymin) { ymax += 1; ymin -= 1; } const pad = (ymax - ymin) * .16; ymin -= pad; ymax += pad;
  const mapX = x => mix(box.left, box.right, (x - xmin) / (xmax - xmin)), mapY = y => mix(box.bottom, box.top, (y - ymin) / (ymax - ymin));
  drawCartesianGrid(ctx, box, xmin, xmax, ymin, ymax, meta.rgb);
  const baseline = mapY(0);
  // shrinking bracket: bright band from C++ left/right
  const bx1 = mapX(frame.left), bx2 = mapX(frame.right);
  const band = ctx.createLinearGradient(bx1, 0, bx2, 0); band.addColorStop(0, rgba(meta.rgb, .02)); band.addColorStop(.5, rgba(meta.rgb, .17)); band.addColorStop(1, rgba(meta.rgb, .02));
  ctx.fillStyle = band; ctx.fillRect(bx1, box.top, Math.max(1, bx2 - bx1), box.bottom - box.top);
  ctx.fillStyle = rgba(meta.rgb, .65); ctx.fillRect(bx1, box.top, 1.2, box.bottom - box.top); ctx.fillRect(bx2 - 1.2, box.top, 1.2, box.bottom - box.top);
  ctx.save(); ctx.beginPath(); ctx.rect(box.left, box.top - 10, box.right - box.left, box.bottom - box.top + 20); ctx.clip();
  ctx.strokeStyle = '#e5f4ff'; ctx.lineWidth = 2.25; ctx.lineJoin = 'round'; ctx.shadowColor = meta.rgb; ctx.shadowBlur = 17; ctx.beginPath(); let started = false;
  model.curve.forEach(p => { if (p.y === null || !Number.isFinite(p.y)) { started = false; return; } const x = mapX(p.x), y = mapY(p.y); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); }); ctx.stroke(); ctx.restore();
  // midpoint probe dropline and residual photon
  const mx = mapX(frame.mid), my = mapY(clamp(frame.fmid, ymin, ymax));
  ctx.save(); ctx.strokeStyle = rgba('255,213,151', .57); ctx.lineWidth = 1.1; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx, baseline); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  glowLine(ctx, mx, box.top, mx, baseline, rgba('255,218,163', .08), 1, 6);
  ctx.fillStyle = '#fff2d8'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(mx, my, 4.3, 0, TAU); ctx.fill();
  const pulse = (clock * .74) % 1;
  ctx.strokeStyle = rgba('255,218,163', (1 - pulse) * .58); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(mx, my, 8 + pulse * 26, 0, TAU); ctx.stroke(); ctx.shadowBlur = 0;
  // root beacon on final frame / if exact endpoints produced zero steps
  if (model.isLast(frame)) {
    const rx = mapX(model.response.root), ry = mapY(clamp(model.response.residual, ymin, ymax));
    ctx.fillStyle = '#fff4d4'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = 28; ctx.beginPath(); ctx.arc(rx, ry, 5.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba('112,255,208', .85); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(rx, ry, 12 + Math.sin(clock * 2.1) * 1.7, 0, TAU); ctx.stroke(); ctx.strokeStyle = rgba('112,255,208', .26); ctx.beginPath(); ctx.arc(rx, ry, 22, 0, TAU); ctx.stroke(); ctx.shadowBlur = 0;
  }
  ctx.restore();
  drawTitleTag(ctx, 'BISECTION BEACON  /  ' + model.fnName + '  /  ' + (model.isLast(frame) ? 'LOCKED x* = ' + formatNumber(model.response.root, 11) : 'ITER ' + frame.index + ' / MIDPOINT'), Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .9));
  ctx.save(); ctx.fillStyle = 'rgba(183,211,238,.68)'; ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'center'; ctx.fillText('a = ' + formatNumber(a, 6), mapX(a), box.bottom + 22); ctx.fillText('b = ' + formatNumber(b, 6), mapX(b), box.bottom + 22); ctx.restore();
}

function drawExtremum(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.extremum;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 30);
  const box = plotBox(w, h); const r = model.response; const span = model.b - model.a; const xmin = model.a - span * .08, xmax = model.b + span * .08;
  const vals = model.curve.map(p => p.y).concat([r.value]).filter(v => v !== null && Number.isFinite(v));
  let ymin = Math.min(...vals), ymax = Math.max(...vals); if (ymax === ymin) { ymax += 1; ymin -= 1; } const pad = (ymax - ymin) * .18; ymin -= pad; ymax += pad;
  const mapX = x => mix(box.left, box.right, (x - xmin) / (xmax - xmin)), mapY = y => mix(box.bottom, box.top, (y - ymin) / (ymax - ymin));
  drawCartesianGrid(ctx, box, xmin, xmax, ymin, ymax, meta.rgb);
  ctx.save();
  const fill = ctx.createLinearGradient(0, box.top, 0, box.bottom); fill.addColorStop(0, rgba('183,161,255', .19)); fill.addColorStop(.66, rgba('183,161,255', .035)); fill.addColorStop(1, rgba('183,161,255', 0));
  ctx.beginPath(); let started = false;
  model.curve.forEach(p => { if (p.y === null || !Number.isFinite(p.y)) { started = false; return; } const x = mapX(p.x), y = mapY(p.y); if (!started) { ctx.moveTo(x, box.bottom); ctx.lineTo(x, y); started = true; } else ctx.lineTo(x, y); });
  ctx.lineTo(mapX(model.curve[model.curve.length - 1].x), box.bottom); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  ctx.beginPath(); started = false;
  model.curve.forEach(p => { if (p.y === null || !Number.isFinite(p.y)) { started = false; return; } const x = mapX(p.x), y = mapY(p.y); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); });
  ctx.strokeStyle = '#f2ecff'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.shadowColor = meta.rgb; ctx.shadowBlur = 19; ctx.stroke(); ctx.shadowBlur = 0;
  const ox = mapX(r.x), oy = mapY(r.value);
  glowLine(ctx, ox, oy, ox, box.bottom, rgba('183,161,255', .32), 1.1, 9);
  const beam = ctx.createLinearGradient(ox, oy, ox, box.bottom); beam.addColorStop(0, rgba('255,205,145', .25)); beam.addColorStop(1, rgba('183,161,255', 0));
  ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(ox - 9, oy); ctx.lineTo(ox + 9, oy); ctx.lineTo(ox + 21, box.bottom); ctx.lineTo(ox - 21, box.bottom); ctx.closePath(); ctx.fill();
  const pulse1 = (clock * .48) % 1, pulse2 = (clock * .48 + .5) % 1;
  [pulse1, pulse2].forEach(p => { ctx.strokeStyle = rgba('255,213,149', (1 - p) * .58); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(ox, oy, 9 + p * 45, 0, TAU); ctx.stroke(); });
  const halo = ctx.createRadialGradient(ox, oy, 0, ox, oy, 30); halo.addColorStop(0, 'rgba(255,246,221,.96)'); halo.addColorStop(.18, rgba('255,205,137', .82)); halo.addColorStop(.5, rgba('183,161,255', .29)); halo.addColorStop(1, rgba('183,161,255', 0));
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ox, oy, 30, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff8e9'; ctx.shadowColor = '#ffd38f'; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(ox, oy, 4.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba('255,221,162', .35); ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(box.left, oy); ctx.lineTo(ox, oy); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  const modeText = r.mode === 1 ? 'MINIMUM' : 'MAXIMUM';
  drawTitleTag(ctx, 'SUPPORTED POLYNOMIAL ORBIT  /  ' + modeText + '  /  x* = ' + formatNumber(r.x, 10), Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
  ctx.save(); ctx.fillStyle = 'rgba(188,212,240,.68)'; ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'center'; ctx.fillText('a = ' + formatNumber(model.a, 6), mapX(model.a), box.bottom + 22); ctx.fillText('b = ' + formatNumber(model.b, 6), mapX(model.b), box.bottom + 22); ctx.restore();
}

function projectIso(x, y, z) { return { x: (x - z) * .88, y: -y + (x + z) * .28 }; }

function drawLinear(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.linear;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 26);
  const cx = w * .5, cy = Math.max(272, h * .5 - 5), scale = Math.min(w * .215, Math.max(112, (h - 265) * .32)); const x = model.response.x; const n = x.length;
  ctx.save();
  if (n === 2) {
    const half = Math.max(3.4, Math.abs(x[0]) * 1.7 + 1.4, Math.abs(x[1]) * 1.7 + 1.4);
    const mapX = v => cx + v / half * scale, mapY = v => cy - v / half * scale;
    for (let j = -3; j <= 3; j++) { ctx.strokeStyle = rgba(meta.rgb, j === 0 ? .2 : .07); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx + j * scale / 3.4, cy - scale); ctx.lineTo(cx + j * scale / 3.4, cy + scale); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - scale, cy + j * scale / 3.4); ctx.lineTo(cx + scale, cy + j * scale / 3.4); ctx.stroke(); }
    const colors = [meta.accent, meta.accent2];
    ctx.save(); ctx.beginPath(); ctx.rect(cx - scale, cy - scale, scale * 2, scale * 2); ctx.clip();
    model.equations.forEach((row, index) => {
      const [a, b, c] = row; ctx.save(); ctx.strokeStyle = colors[index]; ctx.lineWidth = 2.15; ctx.shadowColor = colors[index]; ctx.shadowBlur = 15;
      ctx.beginPath();
      if (Math.abs(b) < 1e-15) { if (Math.abs(a) > 1e-15) { const px = mapX(c / a); ctx.moveTo(px, cy - scale); ctx.lineTo(px, cy + scale); } }
      else { const x1 = -half, y1 = (c - a * x1) / b, x2 = half, y2 = (c - a * x2) / b; ctx.moveTo(mapX(x1), mapY(y1)); ctx.lineTo(mapX(x2), mapY(y2)); }
      ctx.stroke(); ctx.restore();
    });
    ctx.restore();
    const px = mapX(x[0]), py = mapY(x[1]); const pulse = (clock * .52) % 1;
    ctx.strokeStyle = rgba('255,214,155', (1 - pulse) * .65); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, 9 + pulse * 39, 0, TAU); ctx.stroke();
    const halo = ctx.createRadialGradient(px, py, 0, px, py, 29); halo.addColorStop(0, '#fff7e7'); halo.addColorStop(.18, rgba('255,206,139', .85)); halo.addColorStop(.54, rgba('127,180,255', .27)); halo.addColorStop(1, rgba('127,180,255', 0)); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(px, py, 29, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff9ed'; ctx.shadowColor = '#ffd38f'; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(px, py, 4.6, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba('255,224,175', .26); ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, cy + scale); ctx.moveTo(px, py); ctx.lineTo(cx - scale, py); ctx.stroke(); ctx.setLineDash([]);
  } else {
    const radiusWorld = Math.max(2.4, Math.max(...x.map(v => Math.abs(v))) + 1.4);
    const sx = cx, sy = cy - 2; const factor = radiusWorld * scale / 1.42; // world unit to pixel
    const P = (vx, vy, vz) => { const p = projectIso(vx, vy, vz); return { x: sx + p.x * factor / radiusWorld * 1.02, y: sy + p.y * factor / radiusWorld * 1.02 }; };
    ctx.save(); ctx.globalAlpha = .95;
    // three translucent coordinate planes X=x1, Y=x2, Z=x3 crossing at native solution
    const planes = [
      { color: meta.accent, points: [[x[0], -radiusWorld, -radiusWorld], [x[0], radiusWorld, -radiusWorld], [x[0], radiusWorld, radiusWorld], [x[0], -radiusWorld, radiusWorld]] },
      { color: '#ffd38f', points: [[-radiusWorld, x[1], -radiusWorld], [radiusWorld, x[1], -radiusWorld], [radiusWorld, x[1], radiusWorld], [-radiusWorld, x[1], radiusWorld]] },
      { color: meta.accent2, points: [[-radiusWorld, -radiusWorld, x[2]], [radiusWorld, -radiusWorld, x[2]], [radiusWorld, radiusWorld, x[2]], [-radiusWorld, radiusWorld, x[2]]] }
    ];
    planes.forEach((plane, pi) => {
      ctx.beginPath(); plane.points.forEach((p, i) => { const q = P(...p); if (!i) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); }); ctx.closePath();
      ctx.fillStyle = pi === 0 ? rgba('127,180,255', .12) : pi === 1 ? 'rgba(255,211,143,.073)' : rgba('168,156,255', .10); ctx.fill(); ctx.strokeStyle = plane.color + 'aa'; ctx.lineWidth = 1.35; ctx.shadowColor = plane.color; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
    });
    ctx.restore();
    // spatial coordinate axes
    [[[-radiusWorld, 0, 0], [radiusWorld, 0, 0]], [[0, -radiusWorld, 0], [0, radiusWorld, 0]], [[0, 0, -radiusWorld], [0, 0, radiusWorld]]].forEach(([a, b]) => { const p = P(...a), q = P(...b); ctx.strokeStyle = 'rgba(168,201,241,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); });
    const origin = P(0, 0, 0), point = P(x[0], x[1], x[2]);
    glowLine(ctx, origin.x, origin.y, point.x, point.y, 'rgba(255,231,190,.83)', 2.2, 16);
    ctx.fillStyle = meta.accent; ctx.beginPath(); ctx.arc(origin.x, origin.y, 2.8, 0, TAU); ctx.fill();
    const pulse = (clock * .53) % 1; ctx.strokeStyle = rgba('255,218,161', (1 - pulse) * .61); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(point.x, point.y, 10 + pulse * 40, 0, TAU); ctx.stroke();
    const halo = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, 31); halo.addColorStop(0, '#fff8e8'); halo.addColorStop(.19, 'rgba(255,210,148,.87)'); halo.addColorStop(.55, 'rgba(179,162,255,.26)'); halo.addColorStop(1, 'rgba(179,162,255,0)'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(point.x, point.y, 31, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fffaf0'; ctx.shadowColor = '#ffd38f'; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(point.x, point.y, 4.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  }
  ctx.restore();
  drawTitleTag(ctx, 'SCALED PARTIAL PIVOTING  /  ' + n + ' UNKNOWNS  /  VERIFIED BY C++', Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
}

function drawQuadratic(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.quadratic;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb);
  const cx = w * .5, cy = Math.max(257, h * .5 - 5); const r = model.response; const extent = Math.max(1.35, Math.abs(r.re1) * 1.22, Math.abs(r.im1) * 1.32, Math.abs(r.re2) * 1.22, Math.abs(r.im2) * 1.32);
  const unit = Math.min(w * .265, Math.max(102, (h - 280) * .325)) / extent;
  const mapX = v => cx + v * unit, mapY = v => cy - v * unit;
  ctx.save();
  // complex plane celestial grid
  for (let j = -4; j <= 4; j++) { const xg = cx + j * unit * extent / 4, yg = cy + j * unit * extent / 4; ctx.strokeStyle = rgba(meta.rgb, j === 0 ? .27 : .07); ctx.lineWidth = j === 0 ? 1.2 : 1; ctx.beginPath(); ctx.moveTo(xg, cy - unit * extent); ctx.lineTo(xg, cy + unit * extent); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - unit * extent, yg); ctx.lineTo(cx + unit * extent, yg); ctx.stroke(); }
  // celestial rings (pure ornament)
  [.38, .66, .95].forEach((ratio, idx) => { ctx.strokeStyle = rgba(idx === 1 ? '255,211,143' : '255,154,130', .13); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, unit * extent * ratio, 0, TAU); ctx.stroke(); });
  ctx.save(); ctx.strokeStyle = rgba('255,211,143', .28); ctx.lineWidth = 1; ctx.setLineDash([2, 7]); ctx.beginPath(); ctx.arc(cx, cy, unit * extent * .75, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  // axis arrows
  ctx.strokeStyle = 'rgba(197,218,244,.38)'; ctx.lineWidth = 1.25; ctx.beginPath(); ctx.moveTo(cx - unit * extent, cy); ctx.lineTo(cx + unit * extent, cy); ctx.moveTo(cx, cy + unit * extent); ctx.lineTo(cx, cy - unit * extent); ctx.stroke();
  ctx.fillStyle = 'rgba(190,215,244,.58)'; ctx.font = '500 10px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('REAL', cx + unit * extent - 26, cy - 8); ctx.fillText('IMAG', cx + 8, cy - unit * extent + 12);
  const roots = [{ re: r.re1, im: r.im1, color: meta.accent, fill: '255,186,163' }, { re: r.re2, im: r.im2, color: meta.accent2, fill: '255,222,143' }];
  const same = r.re1 === r.re2 && r.im1 === r.im2;
  roots.forEach((root, index) => {
    if (same && index === 1) return;
    const px = mapX(root.re), py = mapY(root.im); const pulse = (clock * .44 + index * .34) % 1;
    ctx.strokeStyle = rgba(root.fill, (1 - pulse) * .61); ctx.lineWidth = 1.45; ctx.beginPath(); ctx.arc(px, py, 8 + pulse * 36, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(root.fill, .30); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, 19, 0, TAU); ctx.stroke();
    const halo = ctx.createRadialGradient(px, py, 0, px, py, 28); halo.addColorStop(0, 'rgba(255,248,234,.98)'); halo.addColorStop(.17, rgba(root.fill, .87)); halo.addColorStop(.52, root.color + '40'); halo.addColorStop(1, root.color + '00'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(px, py, 28, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fffaf0'; ctx.shadowColor = root.color; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(px, py, 4.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  });
  if (r.kind === 0) { ctx.strokeStyle = 'rgba(255,222,156,.22)'; ctx.setLineDash([3, 6]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mapX(r.re1), mapY(r.im1)); ctx.lineTo(mapX(r.re2), mapY(r.im2)); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
  const kind = r.kind === 2 ? 'TWO DISTINCT REAL ROOTS' : r.kind === 1 ? 'A REPEATED REAL ROOT' : 'A CONJUGATE PAIR IN ℂ';
  drawTitleTag(ctx, 'ROOTS IN THE COMPLEX PLANE  /  ' + kind, Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
}

function drawMatrix(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.matrix;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 30);
  const cx = w * .5, cy = Math.max(257, h * .5 - 5); const size = Math.min(w * .29, Math.max(108, (h - 280) * .335));
  const [a, b, c, d] = model.numeric; let maxAbs = Math.max(1, Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
  const scale = size / maxAbs; const clampVal = v => clamp(v, -size * 1.55, size * 1.55);
  const P = (x, y) => ({ x: cx + clampVal(a * x + b * y) * scale, y: cy - clampVal(c * x + d * y) * scale });
  ctx.save();
  // original orthogonal reference grid
  ctx.strokeStyle = 'rgba(164,198,238,.085)'; ctx.lineWidth = 1;
  for (let j = -5; j <= 5; j++) { const t = j * maxAbs / 5; ctx.beginPath(); let p0 = { x: cx + t * scale, y: cy - size * 1.1 }, p1 = { x: cx + t * scale, y: cy + size * 1.1 }; ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); ctx.beginPath(); p0 = { x: cx - size * 1.1, y: cy + t * scale }; p1 = { x: cx + size * 1.1, y: cy + t * scale }; ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); }
  // transformed luminous lattice from native result matrix
  const drawFamily = (vertical, color, glow) => {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.15; ctx.shadowColor = color; ctx.shadowBlur = glow;
    for (let j = -6; j <= 6; j++) {
      const t = j * maxAbs / 6; const A = vertical ? P(t, -maxAbs) : P(-maxAbs, t), B = vertical ? P(t, maxAbs) : P(maxAbs, t);
      const grad = ctx.createLinearGradient(A.x, A.y, B.x, B.y); grad.addColorStop(0, rgba(meta.rgb, 0)); grad.addColorStop(.22, rgba(meta.rgb, .48)); grad.addColorStop(.78, rgba(meta.rgb, .48)); grad.addColorStop(1, rgba(meta.rgb, 0)); ctx.strokeStyle = grad; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    }
    ctx.restore();
  };
  drawFamily(true, meta.accent, 9); drawFamily(false, meta.accent, 9);
  // transformed basis images: columns of C
  const origin = P(0, 0); const e1 = P(1, 0), e2 = P(0, 1);
  glowLine(ctx, origin.x, origin.y, e1.x, e1.y, '#ffd38f', 3, 16); glowLine(ctx, origin.x, origin.y, e2.x, e2.y, '#ff9fb8', 3, 16);
  const pulse = .5 + .5 * Math.sin(clock * 1.6); ctx.fillStyle = '#fff5e2'; ctx.shadowColor = meta.accent; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(origin.x, origin.y, 3.6 + pulse * .6, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  // bright lattice intersections
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const pt = P(i * maxAbs / 3, j * maxAbs / 3); const near = Math.hypot(pt.x - cx, pt.y - cy) < size * 1.22; if (!near) continue; ctx.fillStyle = rgba('128,234,225', .24 + .2 * (i === 0 || j === 0)); ctx.beginPath(); ctx.arc(pt.x, pt.y, 1.3, 0, TAU); ctx.fill(); }
  ctx.restore();
  drawTitleTag(ctx, 'LINEAR TRANSFORMATION  /  ' + model.operationLabel + '  /  C = ' + model.symbolic, Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
}

function drawRadix(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.base;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 39);
  const r = model.response; const cx = w * .5, cy = Math.max(260, h * .5 - 5); const artW = Math.min(w * .82, 720); const left = cx - artW * .43, right = cx + artW * .43;
  const prismHalf = Math.min(78, artW * .115), prismHeight = Math.min(150, Math.max(105, h * .195));
  const inChars = Array.from(String(r.input)); const outChars = Array.from(String(r.value));
  const maxChars = Math.max(inChars.length, outChars.length); const available = Math.max(130, (h - 330) * .71); const gap = Math.min(27, available / Math.max(1, maxChars - 1));
  const topY = cy - gap * (maxChars - 1) / 2;
  ctx.save();
  // prism aura and body
  const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, prismHeight * 1.38); aura.addColorStop(0, 'rgba(216,245,111,.19)'); aura.addColorStop(.38, 'rgba(94,224,255,.11)'); aura.addColorStop(.73, 'rgba(146,139,255,.045)'); aura.addColorStop(1, 'rgba(94,224,255,0)'); ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(cx, cy, prismHeight * 1.38, 0, TAU); ctx.fill();
  for (let j = 0; j < 3; j++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(clock * .09 * (j % 2 ? -1 : 1) + j * 1.047); ctx.strokeStyle = rgba(j === 1 ? '255,224,151' : meta.rgb, .18 - j * .025); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, prismHalf * (1.25 + j * .19), 0, TAU); ctx.stroke(); ctx.restore(); }
  ctx.beginPath(); ctx.moveTo(cx, cy - prismHeight); ctx.lineTo(cx + prismHalf, cy); ctx.lineTo(cx, cy + prismHeight); ctx.lineTo(cx - prismHalf, cy); ctx.closePath();
  const body = ctx.createLinearGradient(cx - prismHalf, cy - prismHeight, cx + prismHalf, cy + prismHeight); body.addColorStop(0, rgba(meta.rgb, .18)); body.addColorStop(.44, rgba('94,224,255', .11)); body.addColorStop(.55, rgba('200,173,255', .12)); body.addColorStop(1, rgba('255,211,143', .075)); ctx.fillStyle = body; ctx.fill();
  const hierarchy = [rgba('255,226,162', .95), rgba(meta.rgb, .9), rgba(meta.accent2, .82)];
  ctx.lineWidth = 1.6; ctx.shadowColor = meta.rgb; ctx.shadowBlur = 20; ctx.strokeStyle = hierarchy[0]; ctx.stroke(); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.moveTo(cx, cy - prismHeight); ctx.lineTo(cx, cy + prismHeight); ctx.strokeStyle = 'rgba(238,250,210,.22)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - prismHalf, cy); ctx.lineTo(cx + prismHalf, cy); ctx.strokeStyle = 'rgba(238,250,210,.17)'; ctx.lineWidth = 1; ctx.stroke();
  // curved photon channels from input glyphs through prism to output glyphs
  const paths = [];
  const beamCount = Math.min(18, Math.max(inChars.length, outChars.length));
  for (let i = 0; i < beamCount; i++) {
    const ii = inChars.length ? i % inChars.length : 0; const oi = outChars.length ? i % outChars.length : 0;
    const iy = topY + (inChars.length > 1 ? ii * gap : 0), oy = topY + (outChars.length > 1 ? oi * gap : 0);
    paths.push({ sx: left, sy: iy, ox: right, oy, color: i % 2 ? meta.accent2 : meta.rgb });
    ctx.beginPath(); ctx.moveTo(left + 11, iy); ctx.bezierCurveTo(left + artW * .19, iy, cx - prismHalf * 1.65, cy - 18, cx - prismHalf * .45, cy + (i % 5 - 2) * 6); ctx.strokeStyle = rgba('216,245,111', .13); ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + prismHalf * .45, cy + (i % 5 - 2) * 6); ctx.bezierCurveTo(cx + prismHalf * 1.65, cy + 18, right - artW * .19, oy, right - 11, oy); ctx.strokeStyle = rgba(i % 2 ? '94,224,255' : '255,221,150', .13); ctx.lineWidth = 1; ctx.stroke();
  }
  // moving light motes (pure decoration along the described optical paths)
  paths.forEach((path, i) => {
    const t = (clock * .23 + i * .131) % 1;
    if (t < .45) { const u = t / .45; const px = mix(path.sx + 11, cx - prismHalf * .45, u), py = mix(path.sy, cy + (i % 5 - 2) * 6, u); ctx.fillStyle = rgba('216,245,111', Math.sin(u * Math.PI) * .76); ctx.beginPath(); ctx.arc(px, py, 1.65, 0, TAU); ctx.fill(); }
    else { const u = (t - .45) / .55; const px = mix(cx + prismHalf * .45, path.ox - 11, u), py = mix(cy + (i % 5 - 2) * 6, path.oy, u); ctx.fillStyle = rgba(i % 2 ? '94,224,255' : '255,221,150', Math.sin(u * Math.PI) * .83); ctx.beginPath(); ctx.arc(px, py, 1.8, 0, TAU); ctx.fill(); }
  });
  // input glyphs from native response.input
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  inChars.forEach((ch, i) => { const y = topY + (inChars.length > 1 ? i * gap : 0); const active = Math.floor(clock * 5) % Math.max(1, inChars.length) === i; ctx.save(); ctx.font = '500 ' + Math.min(23, Math.max(15, gap * .75)) + 'px "JetBrains Mono",Consolas,monospace'; ctx.fillStyle = active ? '#f7ffd7' : rgba(meta.rgb, .88); ctx.shadowColor = meta.rgb; ctx.shadowBlur = active ? 17 : 7; ctx.fillText(ch, left, y); ctx.restore(); ctx.fillStyle = rgba(meta.rgb, .28); ctx.beginPath(); ctx.arc(left + 14, y, 1.4, 0, TAU); ctx.fill(); });
  // output glyphs from native response.value
  outChars.forEach((ch, i) => { const y = topY + (outChars.length > 1 ? i * gap : 0); const active = Math.floor(clock * 5) % Math.max(1, outChars.length) === i; ctx.save(); ctx.font = '500 ' + Math.min(23, Math.max(15, gap * .75)) + 'px "JetBrains Mono",Consolas,monospace'; ctx.fillStyle = active ? '#fff4d2' : 'rgba(229,214,255,.95)'; ctx.shadowColor = meta.accent2; ctx.shadowBlur = active ? 20 : 9; ctx.fillText(ch, right, y); ctx.restore(); ctx.fillStyle = 'rgba(255,225,162,.36)'; ctx.beginPath(); ctx.arc(right - 14, y, 1.4, 0, TAU); ctx.fill(); });
  ctx.font = '500 9px "JetBrains Mono",Consolas,monospace'; ctx.fillStyle = rgba(meta.rgb, .8); ctx.textAlign = 'center'; ctx.fillText('BASE ' + r.inBase, left, cy + Math.max(72, gap * maxChars * .5 + 19)); ctx.fillStyle = 'rgba(220,209,255,.85)'; ctx.fillText('BASE ' + r.outBase, right, cy + Math.max(72, gap * maxChars * .5 + 19));
  ctx.restore();
  drawTitleTag(ctx, 'POSITIONAL PRISM  /  ' + r.inBase + ' → ' + r.outBase + '  /  EXACT SIGNED 64-BIT CONVERSION', Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .9));
}

function drawHighPrecision(ctx, w, h, model, frame, clock) {
  const meta = LAB_META.high;
  drawBackdrop(ctx, w, h, meta.rgb); drawStars(ctx, w, h, clock, meta.rgb, 37);
  const cx = w * .5, cy = Math.max(262, h * .5 - 5); const radius = Math.min(w * .29, Math.max(114, (h - 280) * .34));
  const value = model.response.value; const chars = Array.from(value);
  ctx.save();
  // cosmic iris / accretion rings
  for (let j = 0; j < 4; j++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(clock * (.035 + j * .014) * (j % 2 ? -1 : 1)); ctx.strokeStyle = rgba(j === 1 ? '255,207,149' : meta.rgb, .16 - j * .02); ctx.lineWidth = j === 1 ? 1.4 : 1; ctx.setLineDash(j === 2 ? [3, 9] : []); ctx.beginPath(); ctx.arc(0, 0, radius * (.68 + j * .15), 0, TAU); ctx.stroke(); ctx.restore(); }
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * .53); core.addColorStop(0, 'rgba(255,246,232,.24)'); core.addColorStop(.24, rgba(meta.rgb, .21)); core.addColorStop(.57, rgba('111,229,255', .085)); core.addColorStop(1, rgba(meta.rgb, 0)); ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, radius * .53, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(clock * .025); ctx.font = 'italic 400 ' + Math.round(radius * .62) + 'px "Newsreader",Georgia,serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,240,219,.90)'; ctx.shadowColor = '#d9b7ff'; ctx.shadowBlur = 28; ctx.fillText('∞', 0, 0); ctx.restore();
  // Decimal digits take their places on two spiral arms: content is the exact native result string.
  const shown = Math.min(chars.length, 140); const golden = 2.399963229728653;
  for (let i = 0; i < shown; i++) {
    const ch = chars[i]; const rank = shown - 1 - i; const angle = rank * golden + clock * .078; const rr = radius * (.29 + .69 * Math.sqrt((i + 1) / shown));
    const x = cx + Math.cos(angle) * rr, y = cy + Math.sin(angle) * rr * .87; const fade = .28 + .62 * (1 - i / Math.max(1, shown)); const size = clamp(21 * Math.sqrt(radius / 190), 13, 24);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(angle) * .12 + (i % 5 - 2) * .025); ctx.font = '500 ' + Math.round(size) + 'px "JetBrains Mono",Consolas,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = i % 3 === 0 ? 'rgba(255,229,180,' + fade + ')' : (i % 3 === 1 ? 'rgba(212,190,255,' + fade + ')' : 'rgba(142,227,255,' + fade + ')'); ctx.shadowColor = i % 3 === 0 ? '#ffd38f' : meta.accent2; ctx.shadowBlur = i === 0 ? 22 : 9; ctx.fillText(ch, 0, 0); ctx.restore();
    if (i % 18 === 0) { ctx.fillStyle = rgba(meta.accent2, .53); ctx.beginPath(); ctx.arc(cx + Math.cos(angle) * rr * 1.055, cy + Math.sin(angle) * rr * .92, 1.5, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  drawTitleTag(ctx, 'ARBITRARY-PRECISION INTEGER  /  ' + chars.length + ' DECIMAL GLYPHS  /  EXACT STRING FROM C++', Math.max(24, w * .06), Math.max(143, h * .205), rgba(meta.rgb, .92));
}

function drawStage(model, width, height, frame, clock) {
  const canvas = document.getElementById('stageCanvas'); if (!canvas || width <= 0 || height <= 0) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelW = Math.round(width * ratio), pixelH = Math.round(height * ratio);
  if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
  const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
  if (model.error) { drawErrorBackdrop(ctx, width, height, model.error); return; }
  if (!frame) return;
  switch (model.labId) {
    case 'pi': drawPi(ctx, width, height, model, frame, clock); break;
    case 'e': drawE(ctx, width, height, model, frame, clock); break;
    case 'integral': drawIntegral(ctx, width, height, model, frame, clock); break;
    case 'derivative': drawDerivative(ctx, width, height, model, frame, clock); break;
    case 'root': drawRoot(ctx, width, height, model, frame, clock); break;
    case 'extremum': drawExtremum(ctx, width, height, model, frame, clock); break;
    case 'linear': drawLinear(ctx, width, height, model, frame, clock); break;
    case 'quadratic': drawQuadratic(ctx, width, height, model, frame, clock); break;
    case 'matrix': drawMatrix(ctx, width, height, model, frame, clock); break;
    case 'base': drawRadix(ctx, width, height, model, frame, clock); break;
    case 'high': drawHighPrecision(ctx, width, height, model, frame, clock); break;
    default: break;
  }
}

/* The background starfield is purely decorative: deterministic pseudo-random coordinates,
   gentle twinkle and occasional shooting stars. No mathematical output is computed here. */
let cosmosStars = null;
let shootingStar = null;
function initCosmos() {
  const count = 170; cosmosStars = [];
  for (let i = 0; i < count; i++) { cosmosStars.push({ x: ((i * 173.137 + 19.71) % 1000) / 1000, y: ((i * 293.811 + 7.17) % 1000) / 1000, r: i % 19 === 0 ? 1.8 : (i % 7 === 0 ? 1.2 : (i % 3 === 0 ? .9 : .55)), phase: (i * 1.937) % TAU, speed: .25 + (i % 9) * .085, tint: i % 5, drift: (i % 4 + 1) * .11 }); }
  return cosmosStars;
}

function drawCosmos(canvas, width, height, time, moving) {
  if (!cosmosStars) initCosmos();
  const ratio = Math.min(window.devicePixelRatio || 1, 2); const pw = Math.round(width * ratio), ph = Math.round(height * ratio);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
  const colors = ['220,238,255', '166,219,255', '255,226,178', '202,188,255', '143,234,222'];
  for (const star of cosmosStars) {
    const x = ((star.x * width + (moving ? time * star.drift : 0)) % width + width) % width; const y = star.y * height;
    const twinkle = moving ? .55 + .45 * Math.sin(time * star.speed + star.phase) : .72; const alpha = (.20 + .42 * ((star.phase / TAU) % .65)) * twinkle;
    ctx.fillStyle = 'rgba(' + colors[star.tint] + ',' + alpha.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, star.r, 0, TAU); ctx.fill();
    if (star.r >= 1.5) { const halo = ctx.createRadialGradient(x, y, 0, x, y, 10); halo.addColorStop(0, 'rgba(' + colors[star.tint] + ',' + (alpha * .34).toFixed(3) + ')'); halo.addColorStop(1, 'rgba(' + colors[star.tint] + ',0)'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.fill(); }
  }
  if (moving) {
    const period = 8.5; const t = (time % period) / period;
    if (t < .19) {
      const u = t / .19; const sx = width * .12 + u * width * .31, sy = height * .12 + u * height * .16;
      const grad = ctx.createLinearGradient(sx, sy, sx - 110, sy - 56); grad.addColorStop(0, 'rgba(255,243,215,.8)'); grad.addColorStop(.25, 'rgba(149,224,255,.36)'); grad.addColorStop(1, 'rgba(149,224,255,0)');
      ctx.strokeStyle = grad; ctx.lineWidth = 1.45; ctx.lineCap = 'round'; ctx.shadowColor = '#a6e8ff'; ctx.shadowBlur = 11; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 110, sy - 56); ctx.stroke(); ctx.shadowBlur = 0;
    }
  }
}
