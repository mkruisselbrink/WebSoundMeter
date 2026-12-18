// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Hardware capture idle auto-release timer and foreground/gesture stream recovery
 * coordinator owned by `AudioSessionController`.
 */

import type { InputSourceMode } from '../../dsp/dsp-worker-protocol.js';

/** Host callbacks required by `HardwareRecoveryController`. */
export interface HardwareRecoveryHost {
  getAudioInputMode(): InputSourceMode;
  getIsPaused(): boolean;
  getHardwareStreamDeferred(): boolean;
  getAutoReleaseMinutes(): number;
  hasEngine(): boolean;
  isHardwareStreamHealthy(): boolean;
  recoverHardwareStreamIfInterrupted(): Promise<boolean>;
  onAutoIdleDisconnect(): void;
  onRecoverySucceeded(): void;
  onRecoveryFailed(): void;
}

/**
 * Manages browser foreground/gesture hardware stream recovery listeners and
 * the configurable warm-pause auto-release standby timer.
 */
export class HardwareRecoveryController {
  private pauseAutoReleaseTimer: ReturnType<typeof setTimeout> | null = null;
  private recoveringHardwareAudio = false;

  private readonly foregroundAudioRecoveryHandler = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    void this.recoverIfNeeded();
  };

  private readonly gestureAudioRecoveryHandler = (): void => {
    if (
      this.host.getAudioInputMode() === 'hardware' &&
      !this.host.getIsPaused() &&
      !this.host.getHardwareStreamDeferred() &&
      this.host.hasEngine() &&
      !this.host.isHardwareStreamHealthy()
    ) {
      void this.recoverIfNeeded();
    }
  };

  constructor(private readonly host: HardwareRecoveryHost) {}

  public attach(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', this.foregroundAudioRecoveryHandler);
      window.addEventListener('pointerdown', this.gestureAudioRecoveryHandler, {
        passive: true,
      });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.foregroundAudioRecoveryHandler);
    }
  }

  public detach(): void {
    this.clearPauseAutoReleaseTimer();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', this.foregroundAudioRecoveryHandler);
      window.removeEventListener('pointerdown', this.gestureAudioRecoveryHandler);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.foregroundAudioRecoveryHandler);
    }
  }

  public clearPauseAutoReleaseTimer(): void {
    if (this.pauseAutoReleaseTimer !== null) {
      clearTimeout(this.pauseAutoReleaseTimer);
      this.pauseAutoReleaseTimer = null;
    }
  }

  public schedulePauseAutoReleaseTimer(): void {
    this.clearPauseAutoReleaseTimer();
    const autoReleaseMinutes = this.host.getAutoReleaseMinutes();
    if (
      this.host.getAudioInputMode() === 'hardware' &&
      this.host.getIsPaused() &&
      !this.host.getHardwareStreamDeferred() &&
      autoReleaseMinutes > 0
    ) {
      const delayMs = autoReleaseMinutes * 60_000;
      this.pauseAutoReleaseTimer = setTimeout(() => {
        this.pauseAutoReleaseTimer = null;
        this.host.onAutoIdleDisconnect();
      }, delayMs);
    }
  }

  public async recoverIfNeeded(): Promise<void> {
    if (
      this.recoveringHardwareAudio ||
      !this.host.hasEngine() ||
      this.host.getAudioInputMode() !== 'hardware' ||
      this.host.getIsPaused() ||
      this.host.getHardwareStreamDeferred() ||
      this.host.isHardwareStreamHealthy()
    ) {
      return;
    }
    this.recoveringHardwareAudio = true;
    try {
      const ok = await this.host.recoverHardwareStreamIfInterrupted();
      if (ok) {
        this.host.onRecoverySucceeded();
      } else {
        this.clearPauseAutoReleaseTimer();
        this.host.onRecoveryFailed();
      }
    } finally {
      this.recoveringHardwareAudio = false;
    }
  }
}
