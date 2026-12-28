import type { ComputedLabModel } from '../../engine/modelBuilder';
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

export function drawLabStage(rc: RenderContext, model: ComputedLabModel): void {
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
      drawIntegral(rc, model.data as Parameters<typeof drawIntegral>[1], model.curve);
      break;
    case 'derivative':
      drawDerivative(rc, model.data as Parameters<typeof drawDerivative>[1], model.curve);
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
      drawQuadratic(rc, model.data as Parameters<typeof drawQuadratic>[1], model.curve);
      break;
    case 'matrix':
      drawMatrix2D(rc, model.data as Parameters<typeof drawMatrix2D>[1]);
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
