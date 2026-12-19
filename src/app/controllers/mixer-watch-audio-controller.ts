// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped controller exposing Mixer Input Watch hardware metadata, live dBFS levels,
 * and engine synchronization (`implements MixerWatchAudioTarget`).
 */

import type { AudioEngine } from '../../audio/audio-engine.js';
import type { AudioDeviceOption } from '../../domain/workspace/types.js';
import type { MixerWatchAudioTarget } from '../../shared-ui/controller-contracts.js';
import type { MixerDeviceIdentity, MixerWatchController } from './mixer-watch-controller.js';
import type { WorkspaceLayoutController } from './workspace-layout-controller.js';

/** Host hooks consumed by `MixerWatchAudioController`. */
export interface MixerWatchAudioHost {
  readonly subscribe: (listener: () => void) => () => void;
  readonly notify: () => void;
  readonly getEngine: () => AudioEngine | null;
  readonly getWorkspace: () => WorkspaceLayoutController;
  readonly getMixerWatch: () => MixerWatchController;
  readonly getAudioDevices: () => readonly AudioDeviceOption[];
  readonly getSelectedDeviceId: () => string;
  readonly getSelectedDeviceLabel: () => string;
  readonly getGlobalReferenceChannel: () => number;
  readonly persistState: (urlMode: 'push' | 'replace' | 'none') => void;
}

/** Exposes Mixer Input Watch audio device status, live channel levels, and engine syncing. */
export class MixerWatchAudioController implements MixerWatchAudioTarget {
  public mixerChannelLevelsDbFs: Readonly<Record<number, number>> = {};

  constructor(private readonly host: MixerWatchAudioHost) {}

  public subscribe(listener: () => void): () => void {
    return this.host.subscribe(listener);
  }

  public get audioDevices(): readonly AudioDeviceOption[] {
    return this.host.getAudioDevices();
  }

  public get selectedDeviceId(): string {
    return this.host.getSelectedDeviceId();
  }

  public get selectedDeviceLabel(): string {
    return this.host.getSelectedDeviceLabel();
  }

  public get globalReferenceChannel(): number {
    return this.host.getGlobalReferenceChannel();
  }

  public get mixerWatchAvailableChannels(): number {
    return this.host.getEngine()?.capture.getMixerWatchAvailableChannels() ?? 16;
  }

  public get mixerWatchSampleRate(): number {
    return this.host.getEngine()?.capture.getMixerWatchSampleRate() ?? 48000;
  }

  public get mixerWatchStatusNotice(): string {
    return this.host.getEngine()?.capture.getMixerWatchStatusNotice() ?? '';
  }

  public getEffectiveMixerDeviceIdentity(): MixerDeviceIdentity {
    const workspace = this.host.getWorkspace();
    const mixerWatch = this.host.getMixerWatch();
    if (workspace.audioInputMode !== 'hardware') {
      return { deviceId: '', deviceLabel: '' };
    }
    if (mixerWatch.config.deviceMode === 'separate-device' && mixerWatch.config.separateDeviceId) {
      return {
        deviceId: mixerWatch.config.separateDeviceId,
        deviceLabel: mixerWatch.config.separateDeviceLabel,
      };
    }
    return {
      deviceId: this.host.getSelectedDeviceId(),
      deviceLabel: this.host.getSelectedDeviceLabel(),
    };
  }

  public syncMixerWatchToEngine(nextConfig = this.host.getMixerWatch().config): void {
    const engine = this.host.getEngine();
    if (!engine) {
      this.host.persistState('none');
      return;
    }
    void engine.capture.setMixerWatchConfig(nextConfig).then(() => {
      if (this.host.getEngine() === engine) {
        this.host.getMixerWatch().syncFromEngine(engine.capture.getMixerWatchConfig());
      }
      this.host.persistState('none');
      this.host.notify();
    });
  }
}
