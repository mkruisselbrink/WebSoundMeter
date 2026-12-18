// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Live telemetry sub-store (`store.live`) wrapping `LiveTelemetryFeed`
 * and notifying `SourceStore` subscribers on 25 Hz frame and ring-log changes.
 */

import type { SourceData } from '../domain/sources/source-data.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import { LiveTelemetryFeed, type SetLiveFramesOptions } from './live-telemetry-feed.js';

/** Live measurement frames, standalone visibility, and feedback ring log API (`store.live`). */
export class LiveTelemetryService {
  private readonly feed = new LiveTelemetryFeed();

  constructor(private readonly notifyLive: () => void) {}

  public getAll(): readonly SourceData[] {
    return this.feed.getLiveSources();
  }

  public get(id?: string): SourceData | null {
    return id ? this.feed.getLiveSource(id) : (this.feed.getLiveSources()[0] ?? null);
  }

  public isVisible(id: string = 'live-measurement'): boolean {
    return this.feed.getLiveSourceVisible(id);
  }

  public setFrames(
    frames: readonly SourceData[],
    mixerOnlyTracks?: readonly DetectedFeedbackTrack[],
    options?: SetLiveFramesOptions,
  ): void {
    this.feed.setLiveFrames(frames, mixerOnlyTracks, options);
    this.notifyLive();
  }

  public setFrame(live: SourceData): void {
    this.setFrames([live]);
  }

  public setStandaloneVisibility(id: string, visible: boolean): void {
    this.feed.setStandaloneLiveVisibility(id, visible);
    this.notifyLive();
  }

  public remove(id: string): void {
    this.feed.removeLiveSource(id);
  }

  public getMixerOnlyFeedbackTracks(): readonly DetectedFeedbackTrack[] {
    return this.feed.getMixerOnlyFeedbackTracks();
  }

  public getFeedbackRingLog(): readonly DetectedFeedbackTrack[] {
    return this.feed.getFeedbackRingLog();
  }

  public clearFeedbackRingLog(): void {
    if (this.feed.clearFeedbackRingLog()) {
      this.notifyLive();
    }
  }
}
