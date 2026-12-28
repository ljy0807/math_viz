export type ThemeMode = 'obsidian' | 'paper';
export type AppPhase = 'boot' | 'auth' | 'atlas' | 'lab';
export type AccountMode = 'demo' | 'writeback' | 'readonly';

export type SectorId = 'spectrum' | 'analysis' | 'algebra' | 'number';

export type LabId =
  | 'pi'
  | 'e'
  | 'integral'
  | 'derivative'
  | 'root'
  | 'extremum'
  | 'linear'
  | 'quadratic'
  | 'matrix'
  | 'base'
  | 'high';

export interface CoreInfo {
  status: number;
  api: number;
  apiMinor?: number;
  product: string;
  title: string;
  sourceHash: string;
  toolchain: string;
  capabilities?: string[];
  accountCapacity: number;
  limits: {
    matrix: number;
    linear: number;
    integration: number;
    expression: number;
    curveSamples?: number;
  };
}

export interface WasmTelemetry {
  method: string;
  argsPreview: string;
  computeMs: number;
  samplePoints: number;
  heapBytes: number;
  sourceFile: string;
  status: number;
  rawResponse: unknown;
}

export interface AccountState {
  mode: AccountMode;
  name: string;
  handle: FileSystemFileHandle | null;
  dirty: boolean;
  hasBackup: boolean;
}

export interface PiFrame {
  n: number;
  value: number;
  absError: number;
}

export interface PiBatchResponse {
  status: 0;
  exactPi: number;
  inscribed: PiFrame[];
  leibniz: PiFrame[];
}

export interface EFrame {
  n: number;
  value: number;
  term: number;
  absError: number;
}

export interface EBatchResponse {
  status: 0;
  exactE: number;
  frames: EFrame[];
}

export interface IntegralSlice {
  x: number | null;
  w: number | null;
  y: number | null;
}

export interface IntegralRacePoint {
  n: number;
  midVal: number | null;
  midErr: number | null;
  trapVal: number | null;
  trapErr: number | null;
  simpVal: number | null;
  simpErr: number | null;
  simpN: number;
  slices: IntegralSlice[];
}

export interface IntegralBatchResponse {
  status: 0;
  id: number;
  a: number;
  b: number;
  n: number;
  hasExact: boolean;
  exact: number | null;
  midpoint: number;
  trapezoid: number | null;
  simpson: number | null;
  simpsonEffectiveN: number;
  race: IntegralRacePoint[];
}

export interface DerivativeFrame {
  h: number;
  value: number;
  leftPoint: number;
  rightPoint: number;
  leftValue: number;
  rightValue: number;
  absError: number | null;
}

export interface DerivativeSweepPoint {
  h: number;
  value: number;
  absError: number;
}

export interface DerivativeBatchResponse {
  status: 0;
  id: number;
  x: number;
  h: number;
  value: number;
  centerValue: number;
  hasExact: boolean;
  exact: number | null;
  leftPoint: number;
  rightPoint: number;
  leftValue: number;
  rightValue: number;
  frames: DerivativeFrame[];
  errorSweep: DerivativeSweepPoint[];
}

export interface ZeroStep {
  left: number;
  right: number;
  mid: number;
  fmid: number;
  width: number | null;
}

export interface ZeroBatchResponse {
  status: 0 | 4;
  message: string;
  root: number;
  residual: number;
  iterations: number;
  steps: ZeroStep[];
}

export interface ExtremumStep {
  left: number;
  right: number;
  x1: number;
  x2: number;
  f1: number;
  f2: number;
  bestX: number;
  bestF: number;
}

export interface ExtremumBatchResponse {
  status: 0;
  id: number;
  mode: number;
  x: number;
  value: number;
  evaluations: number;
  steps: ExtremumStep[];
}

export interface LinearElimStep {
  phase: 'init' | 'swap' | 'eliminate' | 'backsub' | 'done';
  pivotCol: number;
  pivotRow: number;
  targetRow: number;
  factor: number | null;
  augMatrix: (number | null)[];
  partialX: (number | null)[];
}

export interface Plane3D {
  a: number;
  b: number;
  c: number;
  d: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface Line3D {
  valid: boolean;
  planeI: number;
  planeJ: number;
  px: number;
  py: number;
  pz: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface LinearBatchResponse {
  status: 0;
  n: number;
  x: number[];
  maxResidual: number;
  relativeResidual: number;
  hasDeterminant: boolean;
  determinant: number | null;
  steps: LinearElimStep[];
  planes: Plane3D[];
  lines: Line3D[];
}

export interface QuadraticBatchResponse {
  status: 0;
  a: number;
  b: number;
  c: number;
  kind: 0 | 1 | 2;
  re1: number;
  im1: number;
  re2: number;
  im2: number;
  discriminantFinite: boolean;
  discriminant: number | null;
  vertexFinite: boolean;
  vertexX: number | null;
  vertexY: number | null;
  residual1: number | null;
  residual2: number | null;
}

export interface MatrixStep {
  phase: string;
  row: number;
  col: number;
  bitIndex: number;
  bitValue: number;
  detail: string;
  terms: string[];
  snapshot: string[];
}

export interface MatrixBatchResponse {
  status: 0;
  op: string;
  rows: number;
  cols: number;
  values: string[];
  isSquare: boolean;
  trace: string | null;
  hasDeterminant: boolean;
  determinant: number | null;
  steps: MatrixStep[];
}

export interface RadixDecodeStep {
  digit: string;
  digitValue: number;
  power: number;
  runningDec: string;
}

export interface RadixEncodeStep {
  dividend: string;
  base: number;
  quotient: string;
  remainder: number;
  digit: string;
}

export interface RadixBatchResponse {
  status: 0;
  input: string;
  inBase: number;
  outBase: number;
  letterCase: number;
  negative: boolean;
  decimalValue: string;
  value: string;
  decodeSteps: RadixDecodeStep[];
  encodeSteps: RadixEncodeStep[];
}

export interface BigIntStep {
  step: number;
  op: string;
  left: string;
  right: string;
  result: string;
  valueStackSize: number;
  opStackSize: number;
}

export interface BigBatchResponse {
  status: 0;
  value: string;
  digits: number;
  negative: boolean;
  totalSteps: number;
  steps: BigIntStep[];
}

export interface NativeFailure {
  status: number;
  message?: string;
  error?: string;
}

export interface CurveData {
  points: Float64Array; // interleaved [x0, y0, x1, y1, ...] straight from WASM HEAPF64
  count: number;
}

export interface LabParams {
  pi: { method: 'race' | 'circle' | 'leibniz'; sides: number; terms: number };
  e: { maxN: number };
  integral: { fnId: number; a: string; b: string; n: number; race: boolean };
  derivative: { fnId: number; x: string; h: string };
  root: { fnId: number; a: string; b: string; autoZoom: boolean };
  extremum: { fnId: number; mode: 0 | 1; a: string; b: string };
  linear: { n: number; A: string[]; b: string[]; viewMode: '3d' | 'elim' };
  quadratic: { a: string; b: string; c: string; viewMode: 'both' | 'parabola' | 'complex' };
  matrix: { op: 'multiply' | 'add' | 'subtract' | 'power' | 'transpose'; n: number; exponent: string; A: string[]; B: string[]; viewMode: 'geom' | 'trace' };
  base: { number: string; inBase: number; outBase: number; letterCase: 1 | 2 };
  high: { expression: string };
}

export interface ConvergenceSeries {
  id: string;
  label: string;
  colorVar: string;
  points: { x: number; xLabel: string; err: number; val?: number }[];
}

export interface PaletteColors {
  bg: string;
  bgCanvas: string;
  surface: string;
  ink: string;
  ink2: string;
  inkMuted: string;
  border: string;
  gridMinor: string;
  gridMajor: string;
  axisLine: string;
  primary: string;
  curve: string;
  ok: string;
  race: string;
  err: string;
  isPaper: boolean;
}
