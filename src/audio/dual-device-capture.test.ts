// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { createDefaultMixerWatchSessionConfig } from '../domain/mixer-watch/model.js';
import { DualDeviceCaptureCoordinator } from './dual-device-capture.js';

describe('DualDeviceCaptureCoordinator', () => {
  it('detects when a separate USB mixer stream should be active and downgrades to local ring buffers', () => {
    const coord = new DualDeviceCaptureCoordinator({
      onPrimaryFallbackChunk: () => {},
      onMixerFallbackChunk: () => {},
    });
    const baseCfg = createDefaultMixerWatchSessionConfig();

    expect(coord.isSeparateMixerActive(true, 'main-dev', baseCfg)).toBe(false);

    const sepCfg = {
      ...baseCfg,
      enabled: true,
      deviceMode: 'separate-device' as const,
      separateDeviceId: 'usb-mixer',
    };
    expect(coord.isSeparateMixerActive(false, 'main-dev', sepCfg)).toBe(false);
    expect(coord.isSeparateMixerActive(true, 'usb-mixer', sepCfg)).toBe(false);
    expect(coord.isSeparateMixerActive(true, 'main-dev', sepCfg)).toBe(true);

    coord.downgradeToLocalRingBuffers();
    expect(coord.ringBufferStorage.headerBuffer).toBeInstanceOf(ArrayBuffer);
    expect(coord.mixerRingBufferStorage.headerBuffer).toBeInstanceOf(ArrayBuffer);
    coord.dispose();
  });

  it('recovers primary and reverts to follow-main with notice when mobile OS preempts primary capture', async () => {
    const coord = new DualDeviceCaptureCoordinator({
      onPrimaryFallbackChunk: () => {},
      onMixerFallbackChunk: () => {},
    });

    vi.spyOn(coord.secondaryMixerRouter, 'startStream').mockResolvedValue(48000);
    vi.spyOn(coord.primaryRouter, 'isStreamHealthy').mockReturnValue(false);
    const recoverSpy = vi
      .spyOn(coord.primaryRouter, 'recoverStreamIfInterrupted')
      .mockResolvedValue(48000);

    const sepCfg = {
      ...createDefaultMixerWatchSessionConfig(),
      enabled: true,
      deviceMode: 'separate-device' as const,
      separateDeviceId: 'usb-mixer',
    };

    const next = await coord.startSecondaryMixerStream({
      isHardwareMode: true,
      selectedDeviceId: 'main-dev',
      isPaused: false,
      config: sepCfg,
    });

    expect(recoverSpy).toHaveBeenCalledTimes(1);
    expect(next.deviceMode).toBe('follow-main');
    expect(coord.getStatusNotice()).toContain('Follow Main Input');

    coord.clearStatusNotice();
    expect(coord.getStatusNotice()).toBe('');
    coord.dispose();
  });
});
