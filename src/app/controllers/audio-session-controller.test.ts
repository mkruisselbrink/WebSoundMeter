// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '../../audio/audio-engine.js';
import { DEFAULT_GENERATOR_CONFIG } from '../../dsp/signal-generator.js';
import { SourceStore } from '../../state/source-store.js';
import { AudioSessionController } from './audio-session-controller.js';
import { MixerWatchController } from './mixer-watch-controller.js';
import { WorkspaceLayoutController } from './workspace-layout-controller.js';

function makeControllerSetup() {
  const workspace = new WorkspaceLayoutController();
  const sources = new SourceStore({
    loadAll: async () => [],
    save: () => {},
    remove: () => {},
  });
  const mixerWatch = new MixerWatchController(() => {});
  const audio = new AudioSessionController(workspace, sources, mixerWatch);
  return { workspace, sources, mixerWatch, audio };
}

describe('AudioSessionController', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('enforces Show-mode hardware generator lockout and resolves effective mixer device identity', () => {
    const { workspace, mixerWatch, audio } = makeControllerSetup();
    const updateGenMock = vi.fn();
    audio.engine = {
      capture: {
        updateGeneratorConfig: updateGenMock,
        getGeneratorConfig: () => ({ enabled: false, type: 'pink', levelDbFs: -12 }),
      },
      slots: {
        getLiveSlot: () => ({ simulatorPreset: 'pa-room-modes' }),
        getLiveSlots: () => [],
      },
    } as unknown as AudioEngine;

    workspace.workspaceMode = 'show';
    workspace.audioInputMode = 'hardware';
    audio.selectedDeviceId = 'hw-main';
    audio.selectedDeviceLabel = 'Focusrite 18i20';
    audio.genConfig = { ...DEFAULT_GENERATOR_CONFIG, enabled: true };

    audio.enforceShowHardwareGeneratorInterlock();
    expect(updateGenMock).toHaveBeenCalledWith({ enabled: false });

    expect(audio.getEffectiveMixerDeviceIdentity()).toEqual({
      deviceId: 'hw-main',
      deviceLabel: 'Focusrite 18i20',
    });

    mixerWatch.updateConfig({
      deviceMode: 'separate-device',
      separateDeviceId: 'usb-x32',
      separateDeviceLabel: 'Behringer X32',
    });
    expect(audio.getEffectiveMixerDeviceIdentity()).toEqual({
      deviceId: 'usb-x32',
      deviceLabel: 'Behringer X32',
    });
  });

  it('handles hardware open failures cleanly and auto-releases mic on warm pause timeout', async () => {
    vi.useFakeTimers();
    const { workspace, audio } = makeControllerSetup();
    const setInputMode = vi
      .fn()
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValue(undefined);
    const disconnectHardwareStreams = vi.fn();

    audio.engine = {
      capture: {
        setInputMode,
        getInputMode: () => 'simulator',
        setPaused: vi.fn(),
        updateGeneratorConfig: vi.fn(),
        getGeneratorConfig: () => ({ enabled: false, type: 'pink', levelDbFs: -12 }),
        listInputDevices: async () => [{ deviceId: 'dev-1', label: 'USB Pre' }],
        getAvailableChannels: () => 2,
        getAvailableOutputChannels: () => 2,
        isHardwareStreamHealthy: () => true,
        disconnectHardwareStreams,
      },
      slots: {
        getLiveSlot: () => ({ simulatorPreset: 'pa-room-modes' }),
        getLiveSlots: () => [],
      },
    } as unknown as AudioEngine;

    await audio.selectInputSource('hardware', 'dev-1');
    expect(audio.audioStatusError).toContain('Permission denied');
    expect(workspace.audioInputMode).toBe('simulator');

    await audio.selectInputSource('hardware', 'dev-1');
    expect(audio.audioStatusError).toBe('');
    expect(workspace.audioInputMode).toBe('hardware');

    audio.setAutoReleaseMinutes(2);
    await audio.togglePause();
    expect(audio.isPaused).toBe(true);
    expect(disconnectHardwareStreams).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2 * 60_000);
    expect(disconnectHardwareStreams).toHaveBeenCalledTimes(1);
    expect(audio.hardwareStreamDeferred).toBe(true);
    expect(audio.hardwareDisconnectReason).toBe('auto-idle');
  });
});
