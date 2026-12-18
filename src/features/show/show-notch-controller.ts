// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Lit ReactiveController managing Show Mode surgical EQ notch insertion,
 * inline confirmation banners, and two-click Show log reset arming.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { EqualizerSourceConfig } from '../../domain/sources/eq-source.js';
import type { DetectedFeedbackTrack } from '../../dsp/feedback-detector.js';
import { formatFrequencyHzOrKhz } from '../../shared-ui/format.js';
import type { NotchConfirmationNotice } from '../../shared-ui/wsm-ring-log-card.js';

export type { NotchConfirmationNotice };

/** Narrow source-store contract required by `ShowNotchController`. */
export interface ShowNotchSourceTarget {
  readonly authored: {
    applyFeedbackNotch(track: DetectedFeedbackTrack): string;
    readonly eq: readonly EqualizerSourceConfig[];
  };
}

/** Narrow persistence contract required by `ShowNotchController`. */
export interface ShowNotchPersistTarget {
  persistState(urlMode: 'push' | 'replace' | 'none'): void;
}

/** ReactiveController managing Show Mode feedback notch application and reset-log confirmation. */
export class ShowNotchController implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  private resetArmTimer: ReturnType<typeof setTimeout> | null = null;

  public resetLogArmed = false;
  public lastNotchConfirmation: NotchConfirmationNotice | null = null;

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    host.addController(this);
  }

  public hostDisconnected(): void {
    this.clearResetArmTimer();
    this.resetLogArmed = false;
  }

  private clearResetArmTimer(): void {
    if (this.resetArmTimer !== null) {
      clearTimeout(this.resetArmTimer);
      this.resetArmTimer = null;
    }
  }

  /** Arms the two-click reset guard on first click, or executes `onConfirm` on second click. */
  public armOrConfirmResetLog(onConfirm: () => void): void {
    if (!this.resetLogArmed) {
      this.resetLogArmed = true;
      this.clearResetArmTimer();
      this.resetArmTimer = setTimeout(() => {
        this.resetLogArmed = false;
        this.resetArmTimer = null;
        this.host.requestUpdate();
      }, 4000);
      this.host.requestUpdate();
      return;
    }
    this.clearResetArmTimer();
    this.resetLogArmed = false;
    this.host.requestUpdate();
    onConfirm();
  }

  /** Applies a surgical notch cut for `track` and records the inline confirmation summary. */
  public applyFeedbackNotch(
    sources: ShowNotchSourceTarget | null,
    audio: ShowNotchPersistTarget | null,
    track: DetectedFeedbackTrack,
  ): void {
    if (!sources) return;
    const eqId = sources.authored.applyFeedbackNotch(track);
    audio?.persistState('none');
    const eq = sources.authored.eq.find((e) => e.id === eqId);
    const clampedFreqHz = Math.max(20, Math.min(20000, Math.round(track.frequencyHz)));
    const matchingBand = eq?.bands.find(
      (b) => Math.abs(b.frequency - clampedFreqHz) / Math.max(1, clampedFreqHz) < 0.05,
    );
    const freqLabel = formatFrequencyHzOrKhz(matchingBand?.frequency ?? clampedFreqHz);
    const cutDb = matchingBand?.gainDb ?? -6;
    const qVal = matchingBand?.q ?? 24;
    this.lastNotchConfirmation = {
      eqId,
      summary: `Notch EQ: ${freqLabel} · ${cutDb.toFixed(0)} dB · Q ${Math.round(qVal)}`,
    };
    this.host.requestUpdate();
  }

  /** Clears any active inline notch confirmation banner. */
  public dismissNotchConfirmation(): void {
    if (this.lastNotchConfirmation === null) return;
    this.lastNotchConfirmation = null;
    this.host.requestUpdate();
  }
}
