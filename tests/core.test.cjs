'use strict';
/*
 * Native/WASM structured-core regression suite.
 * Run after `wasm/build_wasm.ps1` (or `bash wasm/build_wasm.sh`):  node tests/core.test.cjs
 * Every number checked here is returned by the final C++ sources through mv_dispatch.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const createNativeCore = require('../.web-build/generated/math_viz_core.js');
let passed = 0;
function check(name, fn) { try { fn(); passed++; } catch (error) { console.error('FAIL', name, String(error.message).slice(0, 1200)); process.exitCode = 1; } }
function near(actual, expected, eps = 1e-11) { assert.equal(typeof actual, 'number'); assert.ok(Number.isFinite(actual)); assert.ok(Math.abs(actual - expected) <= eps * Math.max(1, Math.abs(expected)), `${actual} ≉ ${expected}`); }

(async () => {
  let c;
  try { c = await createNativeCore({ print() {}, printErr() {} }); } catch (error) { console.error('Cannot instantiate generated core:', String(error.message).slice(0, 500)); process.exit(1); }
  const call = (method, args = '') => JSON.parse(c.ccall('mv_dispatch', 'string', ['string', 'string'], [method, args]));
  const fields = (method, values) => call(method, values.map(String).join('\t'));

  check('info / build fingerprint / unknown method', () => {
    const info = call('info'); const build = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.web-build', 'generated', 'build-info.json'), 'utf8'));
    assert.equal(info.status, 0); assert.equal(info.api, 2); assert.equal(info.product, 'math_viz'); assert.equal(info.sourceHash, build.sourceHash); assert.equal(info.accountCapacity, 100);
    assert.equal(info.limits.expression, 4096); assert.equal(info.limits.linear, 32);
    assert.equal(call('not.a.method').status, 127);
  });

  check('accounts: reload, login status codes, atomic register and canonical LF file', () => {
    assert.deepEqual(call('auth.reload'), { status: 0, count: 1, message: '成功' });
    const original = Buffer.from(c.FS.readFile('/data/accounts.txt')).toString('utf8'); assert.equal(original, 'MATH2026\nstudent01 202620262026\n');
    assert.equal(fields('auth.login', ['student01', '202620262026']).status, 0);
    assert.equal(fields('auth.login', ['student01', '202620262027']).status, 9);
    assert.equal(fields('auth.login', ['nobody', '202620262027']).status, 9);
    assert.equal(fields('auth.register', ['WRONG', 'newuser', '123456789012']).status, 3);
    assert.equal(fields('auth.register', ['MATH2026', 'student01', '123456789012']).status, 5);
    assert.equal(fields('auth.register', ['MATH2026', 'bad name', '123456789012']).status, 4);
    assert.equal(fields('auth.register', ['MATH2026', 'x'.repeat(33), '123456789012']).status, 4);
    assert.equal(fields('auth.register', ['MATH2026', 'newuser', '12345!!!!!!!']).status, 6);
    assert.equal(fields('auth.register', ['MATH2026', 'newuser', '12345678901']).status, 6);
    assert.equal(fields('auth.register', ['MATH2026', 'newuser', '1234567890123']).status, 6);
    assert.equal(Buffer.from(c.FS.readFile('/data/accounts.txt')).toString('utf8'), original, 'rejected registrations must not modify bytes');
    assert.equal(fields('auth.register', ['MATH2026', '新用户甲', '123456789012']).status, 0);
    const stored = Buffer.from(c.FS.readFile('/data/accounts.txt')).toString('utf8'); assert.equal(stored, original + '新用户甲 123456789012\n'); assert.ok(!stored.includes('\r'));
    assert.equal(fields('auth.login', ['新用户甲', '123456789012']).status, 0);
    const reload = call('auth.reload'); assert.equal(reload.status, 0); assert.equal(reload.count, 2);
    assert.equal(fields('auth.register', ['MATH2026', 'newuser', '123456789012']).status, 0);
    assert.equal(call('auth.reload').count, 3);
  });

  check('e: factorial staircase frames and strict integer domain', () => {
    const f1 = fields('e.frame', [1]); assert.equal(f1.status, 0); assert.equal(f1.value, 2); assert.equal(f1.term, 1);
    const f10 = fields('e.frame', [10]); near(f10.value, 2.7182818011463845, 1e-15); near(f10.term, 1 / 3628800, 1e-15);
    near(fields('e.frame', [20]).value, Math.E, 1e-15);
    assert.equal(fields('e.frame', [0]).status, 1); assert.equal(fields('e.frame', [21]).status, 1); assert.equal(call('e.frame', '1.5').status, 1);
  });

  check('π: Leibniz and inscribed polygon core results', () => {
    near(fields('pi.leibniz', [1]).value, 4, 0); near(fields('pi.leibniz', [1000]).value, 3.140592653839794, 1e-15);
    near(fields('pi.inscribed', [96]).value, 3.1414524722854615, 1e-15); near(fields('pi.inscribed', [1000000]).value, 3.1415926535885017, 1e-15);
    assert.equal(fields('pi.inscribed', [2]).status, 1); assert.equal(fields('pi.inscribed', [1000001]).status, 1); assert.equal(fields('pi.leibniz', [0]).status, 1);
    assert.equal(fields('pi.leibniz', [100000001]).status, 1);
  });

  check('definite integrals: midpoint values, slices, overflow and domain guards', () => {
    near(fields('integral.solve', [0, 0, 1, 32]).value, 0.333251953125, 1e-15);
    near(fields('integral.solve', [1, 0, Math.PI, 10000]).value, 2, 1e-8);
    const expResult = fields('integral.solve', [5, 708, 709, 4]); assert.equal(expResult.status, 0); near(expResult.value, 5.181520229262656e307, 1e-14);
    assert.equal(fields('integral.solve', [3, 1, 2, 1]).status, 2, 'tan pole between 1 and 2');
    assert.equal(fields('integral.solve', [3, 0, Math.PI, 100]).status, 2, 'tan pole at π/2');
    assert.equal(fields('integral.solve', [4, -0.1, 1, 1]).status, 2, 'ln outside positive domain');
    assert.equal(fields('integral.solve', [0, 1, 1, 2]).status, 1); assert.equal(fields('integral.solve', [0, 0, 1, 0]).status, 1); assert.equal(fields('integral.solve', [9, 0, 1, 1]).status, 1);
    const slice = fields('integral.slice', [0, 0, 1, 4, 2]); assert.equal(slice.status, 0); assert.equal(slice.x, 0.625); assert.equal(slice.width, 0.25); assert.equal(slice.value, 0.390625);
    assert.equal(fields('integral.slice', [0, 0, 1, 4, 4]).status, 1);
    let sum = 0; for (let i = 0; i < 32; i++) sum += fields('integral.slice', [0, 0, 1, 32, i]).value * (1 / 32); near(sum, fields('integral.solve', [0, 0, 1, 32]).value, 1e-14);
  });

  check('derivatives: central difference, domain neighborhood and cancellation guards', () => {
    const r = fields('derivative.solve', [0, 1.5, 0.001]); assert.equal(r.status, 0); near(r.value, 3, 1e-10); assert.equal(r.leftPoint, 1.499); assert.equal(r.rightPoint, 1.501); near(r.leftValue, 1.499 ** 2, 1e-14); near(r.rightValue, 1.501 ** 2, 1e-14);
    near(fields('derivative.solve', [1, 1.2, 0.1]).value, 0.3617541268134154, 1e-8);
    assert.equal(fields('derivative.solve', [3, Math.PI / 2, 1e-6]).status, 2, 'tan pole in neighborhood');
    assert.equal(fields('derivative.solve', [4, 0.05, 0.1]).status, 2, 'ln domain includes nonpositive');
    assert.equal(fields('derivative.solve', [0, 1e8, 1e-12]).status, 3, 'indistinguishable points');
    assert.equal(fields('derivative.solve', [0, 1, 0]).status, 1); assert.equal(fields('derivative.solve', [0, 1, -0.1]).status, 1); assert.equal(fields('derivative.solve', [8, 1, 0.1]).status, 1, 'unknown function');
  });

  check('zeros: real bisection trace, residual and non-bracketing rejection', () => {
    const exact = fields('zero.solve', [0, 0, 2]); assert.equal(exact.status, 0); assert.equal(exact.root, 1); assert.ok(Math.abs(exact.residual) === 0); assert.equal(exact.iterations, 1); assert.equal(exact.steps.length, 1); assert.equal(exact.steps[0].mid, 1);
    const sinRoot = fields('zero.solve', [1, 3, 4]); assert.equal(sinRoot.status, 0); near(sinRoot.root, Math.PI, 1e-12); assert.ok(Math.abs(sinRoot.residual) < 1e-10); assert.equal(sinRoot.steps.length, sinRoot.iterations); assert.ok(sinRoot.steps.length >= 30);
    let last = null; for (const step of sinRoot.steps) { assert.ok(step.left <= step.mid && step.mid <= step.right); near(Math.sin(step.mid), step.fmid, 1e-14); if (last) assert.ok(step.right - step.left <= (last.right - last.left) / 2 + 1e-15); last = step; }
    near(last.mid, sinRoot.root, 1e-14); near(last.fmid, sinRoot.residual, 1e-14);
    assert.equal(fields('zero.solve', [1, 1e-200, 2e-200]).status, 3, 'same-sign tiny interval');
    assert.equal(fields('zero.solve', [1, 1, 2]).status, 3); assert.equal(fields('zero.solve', [1, 2, 1]).status, 1); assert.equal(fields('zero.solve', [3, -1, 1]).status, 2); assert.equal(fields('zero.solve', [9, 0, 1]).status, 1);
  });

  check('extrema: analytic built-in polynomials across huge/flat ranges and modes', () => {
    let r = fields('extremum.solve', [0, 1, -2, 4]); assert.equal(r.status, 0); assert.equal(r.x, 1); assert.equal(r.value, 0); assert.equal(r.evaluations, 1);
    r = fields('extremum.solve', [0, 0, -10, 13]); assert.equal(r.x, 13); assert.equal(r.value, 144); assert.equal(r.mode, 0);
    r = fields('extremum.solve', [0, 1, -1e100, 1e100]); assert.equal(r.x, 1); assert.equal(r.value, 0);
    r = fields('extremum.solve', [0, 0, -1e100, 1e100]); assert.ok(r.x === -1e100 || r.x === 1e100); assert.ok(r.value > 0 && Number.isFinite(r.value));
    r = fields('extremum.solve', [1, 0, -2, 2]); assert.equal(r.x, 2); assert.equal(r.value, 1);
    r = fields('extremum.solve', [1, 1, -2, 2]); assert.equal(r.x, -2); assert.equal(r.value, -27);
    r = fields('extremum.solve', [2, 1, 0, 3]); assert.equal(r.x, 1); assert.equal(r.value, 0);
    r = fields('extremum.solve', [2, 0, -10, 13]); assert.equal(r.x, 13); assert.equal(r.value, 20736);
    assert.equal(fields('extremum.solve', [0, 2, -1, 2]).status, 1); assert.equal(fields('extremum.solve', [0, 1, 2, -1]).status, 1); assert.equal(fields('extremum.solve', [9, 1, -1, 2]).status, 1);
  });

  check('linear systems: true scaled pivoting, long-double elimination and singularity', () => {
    let r = fields('linear.solve', [2, 2, 1, 1, -1, 7, 2]); assert.equal(r.status, 0); near(r.x[0], 3, 1e-14); near(r.x[1], 1, 1e-14);
    r = fields('linear.solve', [2, 2e-13, 1, 1e-13, 1e-13, 2, 2e-13]); assert.equal(r.status, 0); near(r.x[0], 0, 1e-12); near(r.x[1], 2, 1e-13);
    r = fields('linear.solve', [2, 1e-12, 0, 0, 1e-12, 1e-12, 2e-12]); assert.equal(r.status, 0); near(r.x[0], 1, 1e-12); near(r.x[1], 2, 1e-12);
    r = fields('linear.solve', [3, 2, 1, -1, -3, -1, 2, -2, 1, 2, 8, -11, -3]); assert.equal(r.status, 0); near(r.x[0], 2, 1e-11); near(r.x[1], 3, 1e-11); near(r.x[2], -1, 1e-11);
    assert.equal(fields('linear.solve', [2, 0, 0, 0, 0, 1, 2]).status, 2); assert.equal(fields('linear.solve', [2, 1, 2, 2, 4, 1, 2]).status, 2);
    assert.equal(fields('linear.solve', [0]).status, 1); assert.equal(fields('linear.solve', [33, ...Array(33 * 34).fill(0)]).status, 1); assert.notEqual(fields('linear.solve', [2, 'nan', 0, 0, 1, 1, 1]).status, 0);
    assert.equal(fields('linear.solve', [2, 2, 1, 1, -1, 7]).status, 1, 'missing RHS rejected');
  });

  check('quadratic: stable real roots, repeated and conjugate roots, extreme magnitudes', () => {
    let r = fields('quadratic.solve', [1, -3, 2]); assert.equal(r.status, 0); assert.equal(r.kind, 2); assert.deepEqual([r.re1, r.re2].sort(), [1, 2]); assert.equal(r.a, 1); assert.equal(r.b, -3); assert.equal(r.c, 2);
    r = fields('quadratic.solve', [1, -2, 1]); assert.equal(r.kind, 1); near(r.re1, 1, 1e-14); near(r.re2, 1, 1e-14);
    r = fields('quadratic.solve', [1, -2, 5]); assert.equal(r.kind, 0); near(r.re1, 1, 1e-14); near(r.re2, 1, 1e-14); near(r.im1, 2, 1e-14); near(r.im2, -2, 1e-14);
    r = fields('quadratic.solve', [1e-6, 1e8, 1e4]); assert.equal(r.kind, 2); near(r.re1, -0.0001, 1e-9); near(r.re2, -1e14, 1e-14);
    r = fields('quadratic.solve', [1, 0, -1e308]); assert.equal(r.status, 0); assert.equal(r.kind, 2); near(Math.abs(r.re1), 1e154, 1e-14); assert.equal(r.re2, -r.re1);
    assert.equal(fields('quadratic.solve', [0, 1, 2]).status, 2); assert.equal(fields('quadratic.solve', ['nan', 1, 2]).status, 1); assert.equal(fields('quadratic.solve', [1e-320, 0, -1e308]).status, 3);
  });

  check('matrices: exact 64-bit strings, cancellation-safe big_int sums, shapes/overflow', () => {
    let r = fields('matrix.multiply', [2, 2, 2, 2, 2, 1, 0, 2, 1, 0, 1, 2]); assert.deepEqual(r.values, ['3', '2', '2', '4']); assert.equal(r.rows, 2); assert.equal(r.cols, 2);
    r = fields('matrix.add', [1, 2, 1, 2, 1, 2, 3, 4]); assert.deepEqual(r.values, ['4', '6']);
    r = fields('matrix.subtract', [1, 2, 1, 2, 1, 2, 3, 4]); assert.deepEqual(r.values, ['-2', '-2']);
    r = fields('matrix.transpose', [2, 2, 1, 2, 3, 4]); assert.deepEqual(r.values, ['1', '3', '2', '4']);
    r = fields('matrix.power', [2, 2, 0, 2, 1, 0, 2]); assert.deepEqual(r.values, ['1', '0', '0', '1']);
    r = fields('matrix.power', [2, 2, 3, 2, 1, 0, 2]); assert.deepEqual(r.values, ['8', '12', '0', '8']);
    r = fields('matrix.power', [2, 2, 2, 4000000000, 3999999999, -4000000001, -4000000000]); assert.deepEqual(r.values, ['1', '0', '0', '1']);
    r = fields('matrix.multiply', [1, 1, 1, 1, 50000, 50000]); assert.deepEqual(r.values, ['2500000000']);
    r = fields('matrix.multiply', [1, 1, 1, 1, '9223372036854775807', 1]); assert.deepEqual(r.values, ['9223372036854775807']);
    r = fields('matrix.multiply', [1, 1, 1, 1, '-9223372036854775808', 1]); assert.deepEqual(r.values, ['-9223372036854775808']);
    assert.equal(fields('matrix.multiply', [1, 1, 1, 1, '9223372036854775807', 2]).status, 3);
    assert.equal(fields('matrix.add', [1, 1, 1, 1, '9223372036854775807', 1]).status, 3);
    assert.equal(fields('matrix.power', [2, 2, -1, 1, 0, 0, 1]).status, 4);
    assert.equal(fields('matrix.power', [2, 2, 1000000001, 1, 0, 0, 1]).status, 4);
    assert.equal(fields('matrix.multiply', [2, 2, 1, 1, 1, 2, 3, 4, 1]).status, 2);
    assert.equal(fields('matrix.transpose', [1, 2, 1, 2]).status, 0); assert.equal(fields('matrix.add', [1, 1, 1, 1, 1, 'x']).status, 1);
    assert.equal(fields('matrix.power', [1, 2, 2, 1, 2]).status, 1);
  });

  check('radix conversion: signed extremes, case and validation', () => {
    let r = fields('radix.solve', ['FF', 16, 10, 1]); assert.equal(r.status, 0); assert.equal(r.value, '255'); assert.equal(r.input, 'FF'); assert.equal(r.inBase, 16); assert.equal(r.outBase, 10); assert.equal(r.letterCase, 1);
    r = fields('radix.solve', ['255', 10, 16, 2]); assert.equal(r.value, 'ff'); r = fields('radix.solve', ['255', 10, 16, 1]); assert.equal(r.value, 'FF');
    assert.equal(fields('radix.solve', ['-9223372036854775808', 10, 16, 1]).value, '-8000000000000000'); assert.equal(fields('radix.solve', ['-8000000000000000', 16, 10, 1]).value, '-9223372036854775808');
    assert.equal(fields('radix.solve', ['-1010', 2, 10, 1]).value, '-10'); assert.equal(fields('radix.solve', ['0', 7, 36, 1]).value, '0'); assert.equal(fields('radix.solve', ['zz', 36, 2, 1]).value, '10100001111'); assert.equal(fields('radix.solve', ['z'.repeat(13), 36, 2, 1]).status, 5);
    assert.equal(fields('radix.solve', ['G', 16, 10, 1]).status, 3); assert.equal(fields('radix.solve', ['-', 10, 2, 1]).status, 3); assert.equal(fields('radix.solve', ['', 10, 2, 1]).status, 4);
    assert.equal(fields('radix.solve', ['1', 1, 10, 1]).status, 1); assert.equal(fields('radix.solve', ['1', 10, 37, 1]).status, 1); assert.equal(fields('radix.solve', ['1', 10, 2, 3]).status, 2);
    assert.equal(fields('radix.solve', ['9223372036854775808', 10, 2, 1]).status, 5);
  });

  check('big integers: exact arithmetic, precedence/unary, truncation and parser limits', () => {
    const v = expr => call('big.solve', expr);
    assert.equal(v('2*-3').value, '-6'); assert.equal(v('--3').value, '3'); assert.equal(v('-(1+2)').value, '-3'); assert.equal(v('1+-2').value, '-1'); assert.equal(v('((1+2)*(3+4)-5)/2').value, '8'); assert.equal(v('-7/3').value, '-2'); assert.equal(v('7/-3').value, '-2'); assert.equal(v('(-7)/(-3)').value, '2');
    assert.equal(v('(12345678901234567890+98765432109876543210)*3-7').value, '333333333033333333293');
    assert.equal(v('99999999999999999999999999*99999999999999999999999999-1').value, '9999999999999999999999999800000000000000000000000000');
    assert.equal(v('-1000000000000000000000000001/3').value, '-333333333333333333333333333');
    assert.equal(v('1/0').status, 1); assert.equal(v('1()').status, 1); assert.equal(v('2**3').status, 1); assert.equal(v('1 2').status, 1); assert.equal(v('').status, 1); assert.equal(v('(').status, 1); assert.equal(v('1+').status, 1);
    assert.equal(v('-'.repeat(50000) + '1').status, 1); assert.equal(v('('.repeat(509) + '1' + ')'.repeat(509)).value, '1'); assert.equal(v('('.repeat(520) + '1' + ')'.repeat(520)).status, 1);
    assert.equal(v('9'.repeat(4095)).status, 0); assert.equal(v('9'.repeat(4096)).status, 0); assert.equal(v('9'.repeat(4097)).status, 1);
    assert.equal(v('1\u0001+2').status, 1);
  });

  check('curve evaluation bridge returns native finite numbers or JSON null', () => {
    assert.equal(fields('eval', ['integrand', 0, 0.625]).value, 0.390625); assert.equal(fields('eval', ['extremum', 0, 2]).value, 1); assert.equal(fields('eval', ['zero', 1, 0]).value, 0); near(fields('eval', ['zero', 1, 1]).value, Math.sin(1), 1e-15);
    assert.equal(fields('eval', ['integrand', 5, 1000]).value, null); assert.equal(fields('eval', ['integrand', 4, -1]).value, null); assert.equal(fields('eval', ['zero', 9, 1]).status, 1);
  });

  check('P0 fixes and ABI v3 batch / linear-memory endpoints', () => {
    const info = call('info');
    assert.equal(info.apiMinor, 3);
    assert.ok(info.capabilities.includes('batch-v3'));
    assert.ok(info.capabilities.includes('linear-memory-f64'));

    // P0-1: extremum overflow returns EXTREMUM_OVERFLOW (4), never OK with null
    assert.equal(fields('extremum.solve', [2, 0, 0, 1e80]).status, 4);
    assert.equal(fields('extremum.batch', [0, 0, -1e200, 1e200]).status, 4);
    const extBatch = fields('extremum.batch', [0, 1, -2, 4]);
    assert.equal(extBatch.status, 0); assert.equal(extBatch.x, 1); assert.ok(extBatch.steps.length >= 1);

    // P0-2: bisection overflow-safe midpoint on [-1e308, 1e308] (sin is odd, finite, opposite-sign endpoints)
    const zeroHuge = fields('zero.batch', [1, -1e308, 1e308]);
    assert.equal(zeroHuge.status, 0); assert.ok(Math.abs(zeroHuge.residual) < 1e-10);
    assert.equal(typeof zeroHuge.steps[0].mid, 'number'); assert.ok(Number.isFinite(zeroHuge.steps[0].mid));

    // P0-3: well-conditioned upper-triangular matrix with huge column scale ratio
    const eqLin = fields('linear.batch', [2, 1, 1e13, 0, 1, 1e13 + 1, 1]);
    assert.equal(eqLin.status, 0); near(eqLin.x[0], 1, 1e-10); near(eqLin.x[1], 1, 1e-12);
    assert.ok(eqLin.steps.length >= 2);
    const lin3 = fields('linear.batch', [3, 2, 1, -1, -3, -1, 2, -2, 1, 2, 8, -11, -3]);
    assert.equal(lin3.status, 0); assert.equal(lin3.planes.length, 3); assert.equal(lin3.lines.length, 3);
    near(lin3.planes[0].a, 2, 1e-15); assert.ok(lin3.relativeResidual < 1e-12);

    // P0-4: tan left endpoint at -pi/2 rejected, overflow-safe huge interval
    assert.equal(fields('integral.solve', [3, -Math.PI / 2, 0, 16]).status, 2);
    const intBatch = fields('integral.batch', [0, 0, 1, 32]);
    assert.equal(intBatch.status, 0); assert.equal(intBatch.hasExact, true); near(intBatch.exact, 1 / 3, 1e-14);
    near(intBatch.simpson, 1 / 3, 1e-14); assert.ok(intBatch.race.length >= 4);

    // P0-5 / P0-6: strict decimal parse rejects hex float; big_int_div fast path
    assert.equal(fields('quadratic.solve', ['0x1p2', 0, -4]).status, 1);
    const bigBatch = call('big.batch', '123456789012345678901234567890/3');
    assert.equal(bigBatch.status, 0); assert.equal(bigBatch.value, '41152263004115226300411522630');
    assert.equal(bigBatch.steps.length, 1);

    // Single-pass pi.batch, e.batch, derivative.batch, quadratic.batch, matrix.batch, radix.batch
    const piB = fields('pi.batch', [96, 10000]);
    assert.equal(piB.status, 0); assert.ok(piB.inscribed.length >= 5 && piB.leibniz.length >= 10);
    const eB = fields('e.batch', [20]);
    assert.equal(eB.status, 0); assert.equal(eB.frames.length, 20);
    const dB = fields('derivative.batch', [1, 1.2, 0.05]);
    assert.equal(dB.status, 0); assert.equal(dB.hasExact, true); assert.ok(dB.frames.length >= 5 && dB.errorSweep.length >= 15);
    const qB = fields('quadratic.batch', [1, -3, 2]);
    assert.equal(qB.status, 0); assert.equal(qB.discriminant, 1); near(qB.vertexX, 1.5, 1e-14); near(qB.vertexY, -0.25, 1e-14);
    const mB = fields('matrix.batch', ['power', 3, 3, 3, 3, 5, 1, 1, 0, 0, 1, 1, 0, 0, 1]);
    assert.equal(mB.status, 0); assert.equal(mB.rows, 3); assert.ok(mB.steps.length >= 3); assert.equal(mB.trace, '3');
    const rB = fields('radix.batch', ['FF', 16, 2, 1]);
    assert.equal(rB.status, 0); assert.equal(rB.value, '11111111'); assert.equal(rB.decodeSteps.length, 2); assert.equal(rB.encodeSteps.length, 8);

    // Zero-copy linear memory curve buffer
    const written = c.ccall('mv_sample_curve_f64', 'number', ['number', 'number', 'number', 'number', 'number'], [0, 0, 0, 2, 101]);
    assert.equal(written, 101);
    const ptr = c.ccall('mv_curve_buffer_ptr', 'number', [], []);
    const view = new Float64Array(c.HEAPF64.buffer, ptr, written * 2);
    assert.equal(view[0], 0); assert.equal(view[1], 0);
    near(view[100], 1, 1e-14); near(view[101], 1, 1e-14);
    near(view[200], 2, 1e-14); near(view[201], 4, 1e-14);

    const qWritten = c.ccall('mv_sample_quadratic_f64', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [1, -3, 2, 0, 3, 4]);
    assert.equal(qWritten, 4);
    const qView = new Float64Array(c.HEAPF64.buffer, ptr, 8);
    near(qView[1], 2, 1e-14); near(qView[3], 0, 1e-14); near(qView[5], 0, 1e-14); near(qView[7], 2, 1e-14);
  });

  if (!process.exitCode) console.log(`core.test.cjs: ${passed} regression groups passed`);
  process.exit(process.exitCode || 0);
})().catch(error => { console.error('Unexpected core test failure:', String(error.stack).slice(0, 1800)); process.exit(1); });
