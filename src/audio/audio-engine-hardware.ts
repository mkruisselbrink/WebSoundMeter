// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Hardware stream recovery and secondary Mixer Watch stream coordination helpers
 * extracted from `AudioEngine`.
 */

import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import type { MixerWatchSessionConfig } from '../domain/mixer-watch/model.js';
import type { DualDeviceCaptureCoordinator } from './dual-device-capture.js';

/** Context required to synchronize secondary Mixer Watch capture streams. */
export interface MixerStreamSyncContext {
  readonly capture: DualDeviceCaptureCoordinator;
  readonly selectedDeviceId: string;
  readonly isPaused: boolean;
  readonly isHardwareMode: boolean;
}

/** Context required to recover an interrupted hardware capture stream. */
export interface HardwareRecoveryContext extends MixerStreamSyncContext {
  readonly mixerWatchConfig: MixerWatchSessionConfig;
  readonly getPrimarySampleRate: () => number;
  readonly onPrimarySampleRateChanged: (nextSr: number) => void;
  readonly onMixerConfigUpdated: (nextConfig: MixerWatchSessionConfig) => void;
  readonly onSyncRequired: () => void;
}

/** Attempts to recover interrupted primary and secondary hardware streams. */
export async function recoverHardwareStreams(ctx: HardwareRecoveryContext): Promise<boolean> {
  if (!ctx.isHardwareMode || ctx.isPaused) return true;
  if (ctx.capture.primaryRouter.isStreamHealthy()) {
    if (
      ctx.capture.isSeparateMixerActive(true, ctx.selectedDeviceId, ctx.mixerWatchConfig) &&
      !ctx.capture.secondaryMixerRouter.isStreamHealthy()
    ) {
      const updated = await ctx.capture.startSecondaryMixerStream({
        isHardwareMode: true,
        selectedDeviceId: ctx.selectedDeviceId,
        isPaused: ctx.isPaused,
        config: ctx.mixerWatchConfig,
      });
      ctx.onMixerConfigUpdated(updated);
      ctx.onSyncRequired();
    }
    return true;
  }
  try {
    const sr = await ctx.capture.primaryRouter.recoverStreamIfInterrupted();
    if (sr !== null && sr !== ctx.getPrimarySampleRate()) {
      ctx.onPrimarySampleRateChanged(sr);
    }
    if (
      ctx.capture.primaryRouter.isStreamHealthy() &&
      ctx.capture.isSeparateMixerActive(true, ctx.selectedDeviceId, ctx.mixerWatchConfig)
    ) {
      const updated = await ctx.capture.startSecondaryMixerStream({
        isHardwareMode: true,
        selectedDeviceId: ctx.selectedDeviceId,
        isPaused: ctx.isPaused,
        config: ctx.mixerWatchConfig,
      });
      ctx.onMixerConfigUpdated(updated);
      ctx.onSyncRequired();
    }
    return ctx.capture.primaryRouter.isStreamHealthy();
  } catch {
    return false;
  }
}

/** Starts or stops the secondary mixer hardware stream in response to config updates. */
export async function updateSecondaryMixerStream(
  ctx: MixerStreamSyncContext,
  prev: MixerWatchSessionConfig,
  nextConfig: MixerWatchSessionConfig,
): Promise<{ config: MixerWatchSessionConfig; shouldSync: boolean }> {
  const needsSeparateStream =
    !ctx.isPaused &&
    ctx.capture.isSeparateMixerActive(ctx.isHardwareMode, ctx.selectedDeviceId, nextConfig);

  if (!needsSeparateStream) {
    ctx.capture.secondaryMixerRouter.stopStream();
    return { config: nextConfig, shouldSync: true };
  }

  const deviceChanged =
    prev.deviceMode !== 'separate-device' ||
    prev.separateDeviceId !== nextConfig.separateDeviceId ||
    !ctx.capture.secondaryMixerRouter.isStreamHealthy();

  if (!deviceChanged) {
    return { config: nextConfig, shouldSync: true };
  }

  const updated = await ctx.capture.startSecondaryMixerStream({
    isHardwareMode: ctx.isHardwareMode,
    selectedDeviceId: ctx.selectedDeviceId,
    isPaused: ctx.isPaused,
    config: nextConfig,
  });
  return { config: updated, shouldSync: true };
}

/** Helper signature used by recovery handlers to update primary sample rate. */
export type SampleRatePatchFn = (partial: Partial<MeasurementPipelineConfig>) => void;
