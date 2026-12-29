import type * as THREE from 'three';
import type {
  BigBatchResponse,
  BigIntStep,
  CurveData,
  DerivativeBatchResponse,
  EBatchResponse,
  ExtremumBatchResponse,
  IntegralBatchResponse,
  LinearBatchResponse,
  MatrixBatchResponse,
  PaletteColors,
  PiBatchResponse,
  QuadraticBatchResponse,
  RadixBatchResponse,
  ZeroBatchResponse
} from '../../../types/math';

export type ThreeMode =
  | 'linear3d'
  | 'matrix3d'
  | 'e3d'
  | 'high3d'
  | 'integral3d'
  | 'quadratic3d'
  | 'pi3d'
  | 'derivative3d'
  | 'root3d'
  | 'extremum3d'
  | 'base3d';

export interface ScenePayload {
  linearData?: LinearBatchResponse;
  matrixData?: MatrixBatchResponse;
  eData?: EBatchResponse;
  eActiveIndex?: number;
  highData?: { response: BigBatchResponse; steps: BigIntStep[]; expression: string };
  highActiveIndex?: number;
  integralData?: { response: IntegralBatchResponse; curve?: CurveData; activeIndex: number };
  quadraticData?: { response: QuadraticBatchResponse; curve?: CurveData };
  piData?: { response: PiBatchResponse; activeIndex: number };
  derivativeData?: { response: DerivativeBatchResponse; curve?: CurveData; activeIndex: number };
  rootData?: { response: ZeroBatchResponse; curve?: CurveData; activeIndex: number };
  extremumData?: { response: ExtremumBatchResponse; curve?: CurveData; activeIndex: number };
  baseData?: { response: RadixBatchResponse; activeIndex: number };
  morphT: number;
  palette: PaletteColors;
}

export interface SceneController {
  needsFloor: boolean;
  floorY?: number;
  accentHex: number;
  defaultOrbit: { yaw: number; pitch: number; dist: number };
  update: (t: number, payload: ScenePayload, camera: THREE.PerspectiveCamera, lookTarget: THREE.Vector3) => void;
  dispose: () => void;
}
