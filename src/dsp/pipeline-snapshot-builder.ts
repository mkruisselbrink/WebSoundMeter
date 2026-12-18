// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Snapshot smoothing scratch buffers and input pre-filter configuration
 * helpers for `MeasurementPipeline`.
 */

import type { CalibrationCurve } from 'stagebus/acoustics';
import { createWeightingBiquadCoeffs, interpolateCalibrationCurve } from 'stagebus/acoustics';
import {
  type BiquadCascade,
  OCTAVE_SMOOTHING_FRACTIONS,
  computeBiquadCoefficients,
  smoothMagnitudeOctave,
  smoothPhaseOctave,
} from 'stagebus/dsp';
import type { SourceData } from '../domain/sources/source-data.js';
import type { DelayEstimate, DeconvolutionAnalyzer } from './deconvolution.js';
import type { DetectedFeedbackTrack } from './feedback-detector.js';
import type { MeasurementPipelineConfig } from './measurement-config.js';
import type { SplHistoryData } from './spl-history-types.js';
import type { TransferFunctionAnalyzer } from './transfer-function.js';
import type { BroadbandLevelsSnapshot } from './weighting-meters.js';

/** Applies Z/A/C/1kHz-notch biquad coefficients to the M and R pre-filter cascades. */
export function applyInputPreFilters(
  preFilterM: BiquadCascade,
  preFilterR: BiquadCascade,
  filterType: MeasurementPipelineConfig['inputFilter'],
  sampleRate: number,
): void {
  if (filterType === 'Z') {
    preFilterM.setCoefficientsList([]);
    preFilterR.setCoefficientsList([]);
  } else if (filterType === 'A' || filterType === 'C') {
    const coeffs = createWeightingBiquadCoeffs(filterType, sampleRate);
    preFilterM.setCoefficientsList(coeffs);
    preFilterR.setCoefficientsList(coeffs);
  } else if (filterType === 'notch-1k') {
    const notch = computeBiquadCoefficients({ type: 'notch', frequency: 1000, q: 3.0 }, sampleRate);
    preFilterM.setCoefficientsList([notch]);
    preFilterR.setCoefficientsList([notch]);
  }
}

/** Computes bin-aligned linear gain and phase arrays from a calibration curve. */
export function buildCalibrationArrays(
  curve: CalibrationCurve | null,
  frequencyAxis: Float32Array,
): { gainLinear?: Float32Array; phaseRad?: Float32Array } {
  if (!curve || curve.points.length === 0) {
    return {};
  }
  return interpolateCalibrationCurve(curve, frequencyAxis);
}

/** Pre-allocated smoothing buffers and `SourceData` snapshot assembler. */
export class PipelineSnapshotBuilder {
  private smoothPrefixA: Float64Array;
  private smoothPrefixB: Float64Array;
  private outModule: Float32Array;
  private outMagnitude: Float32Array;
  private outPhaseRe: Float32Array;
  private outPhaseIm: Float32Array;

  constructor(binCount: number) {
    this.smoothPrefixA = new Float64Array(binCount + 1);
    this.smoothPrefixB = new Float64Array(binCount + 1);
    this.outModule = new Float32Array(binCount);
    this.outMagnitude = new Float32Array(binCount);
    this.outPhaseRe = new Float32Array(binCount);
    this.outPhaseIm = new Float32Array(binCount);
  }

  public resize(binCount: number): void {
    this.smoothPrefixA = new Float64Array(binCount + 1);
    this.smoothPrefixB = new Float64Array(binCount + 1);
    this.outModule = new Float32Array(binCount);
    this.outMagnitude = new Float32Array(binCount);
    this.outPhaseRe = new Float32Array(binCount);
    this.outPhaseIm = new Float32Array(binCount);
  }

  public build(
    config: MeasurementPipelineConfig,
    tf: TransferFunctionAnalyzer,
    deconv: DeconvolutionAnalyzer,
    latestDelayEstimate: DelayEstimate,
    levelsSnapshot: BroadbandLevelsSnapshot,
    exportedSplHistory: SplHistoryData | undefined,
    feedbackTracks: DetectedFeedbackTrack[],
  ): SourceData {
    const smoothFrac = OCTAVE_SMOOTHING_FRACTIONS[config.octaveSmoothing];
    let moduleOut = tf.module;
    let magnitudeOut = tf.magnitude;
    let phaseReOut = tf.phaseReal;
    let phaseImOut = tf.phaseImag;
    if (smoothFrac > 0) {
      smoothMagnitudeOctave(tf.module, this.outModule, smoothFrac, this.smoothPrefixA);
      smoothMagnitudeOctave(tf.magnitude, this.outMagnitude, smoothFrac, this.smoothPrefixA);
      smoothPhaseOctave(
        tf.phaseReal,
        tf.phaseImag,
        this.outPhaseRe,
        this.outPhaseIm,
        smoothFrac,
        this.smoothPrefixA,
        this.smoothPrefixB,
      );
      moduleOut = this.outModule;
      magnitudeOut = this.outMagnitude;
      phaseReOut = this.outPhaseRe;
      phaseImOut = this.outPhaseIm;
    }

    return {
      id: config.id,
      name: config.name,
      kind: 'measurement',
      color: config.color,
      visible: true,
      active: true,
      gainOffsetDb: 0,
      delayOffsetMs: 0,
      invertPolarity: false,
      notes: `FFT ${config.fftSize} | ${config.windowType} | Avg: ${config.averagingType} | Delay: ${config.delayMs.toFixed(2)} ms`,
      createdAt: '',
      sampleRate: config.sampleRate,
      freqData: {
        length: tf.binCount,
        frequency: tf.frequency,
        module: moduleOut,
        magnitude: magnitudeOut,
        phaseReal: phaseReOut,
        phaseImag: phaseImOut,
        coherence: tf.coherence,
        peakSquared: tf.peakSquared,
        meanSquared: tf.meanSquared,
      },
      timeData: {
        length: deconv.size,
        timeMs: deconv.timeMs,
        impulse: deconv.impulse,
        stepResponse: deconv.stepResponse,
      },
      levels: levelsSnapshot,
      delayEstimate: latestDelayEstimate,
      ...(exportedSplHistory ? { splHistory: exportedSplHistory } : {}),
      feedbackTracks,
    };
  }
}
