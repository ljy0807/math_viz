import type * as THREE from 'three';
import type {
  BigBatchResponse,
  BigIntStep,
  CurveData,
  EBatchResponse,
  IntegralBatchResponse,
  LinearBatchResponse,
  MatrixBatchResponse,
  PaletteColors,
  PiBatchResponse,
  QuadraticBatchResponse
} from '../../../types/math';

export type ThreeMode =
  | 'linear3d'
  | 'matrix3d'
  | 'e3d'
  | 'high3d'
  | 'integral3d'
  | 'quadratic3d'
  | 'pi3d';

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
  morphT: number;
  palette: PaletteColors;
}

export interface SceneController {
  needsFloor: boolean;
  accentHex: number;
  defaultOrbit: { yaw: number; pitch: number; dist: number };
  update: (t: number, payload: ScenePayload, camera: THREE.PerspectiveCamera, lookTarget: THREE.Vector3) => void;
  dispose: () => void;
}
