import type { ComputedLabModel } from '../../engine/modelBuilder';
import type { LabId, LabParams } from '../../types/math';
import {
  drawBase,
  drawHighPrecision,
  drawLinear2D,
  drawMatrix2D,
  drawQuadratic
} from './renderAlgebraDiscrete';
import { drawDerivative, drawExtremum, drawIntegral, drawRoot } from './renderAnalysis';
import { drawErrorStage, type RenderContext } from './primitives';
import { drawE, drawPi } from './renderSpectrum';

export type LivePatchFn = <K extends LabId>(id: K, patch: Partial<LabParams[K]>) => void;

export function drawLabStage(rc: RenderContext, model: ComputedLabModel, onLivePatch?: LivePatchFn): void {
  if (model.error) {
    drawErrorStage(rc, model.error);
    return;
  }
  switch (model.labId) {
    case 'pi':
      drawPi(rc, model.data as Parameters<typeof drawPi>[1]);
      break;
    case 'e':
      drawE(rc, model.data as Parameters<typeof drawE>[1]);
      break;
    case 'integral':
      drawIntegral(
        rc,
        model.data as Parameters<typeof drawIntegral>[1],
        model.curve,
        onLivePatch ? (patch) => onLivePatch('integral', patch) : undefined
      );
      break;
    case 'derivative':
      drawDerivative(
        rc,
        model.data as Parameters<typeof drawDerivative>[1],
        model.curve,
        onLivePatch ? (patch) => onLivePatch('derivative', patch) : undefined
      );
      break;
    case 'root':
      drawRoot(rc, model.data as Parameters<typeof drawRoot>[1], model.curve);
      break;
    case 'extremum':
      drawExtremum(rc, model.data as Parameters<typeof drawExtremum>[1], model.curve);
      break;
    case 'linear':
      drawLinear2D(rc, model.data as Parameters<typeof drawLinear2D>[1]);
      break;
    case 'quadratic':
      drawQuadratic(
        rc,
        model.data as Parameters<typeof drawQuadratic>[1],
        model.curve,
        onLivePatch ? (patch) => onLivePatch('quadratic', patch) : undefined
      );
      break;
    case 'matrix':
      drawMatrix2D(
        rc,
        model.data as Parameters<typeof drawMatrix2D>[1],
        onLivePatch
          ? (col, vx, vy) => {
              const md = model.data as { inputA: string[]; n: number };
              if (md.n === 2) {
                const next = [...md.inputA];
                next[col] = String(vx);
                next[2 + col] = String(vy);
                onLivePatch('matrix', { A: next });
              }
            }
          : undefined
      );
      break;
    case 'base':
      drawBase(rc, model.data as Parameters<typeof drawBase>[1]);
      break;
    case 'high':
      drawHighPrecision(rc, model.data as Parameters<typeof drawHighPrecision>[1]);
      break;
    default:
      break;
  }
}
