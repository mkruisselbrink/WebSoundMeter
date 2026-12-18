// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  createEmptyFrequencyDomainData,
  createEmptyTimeDomainData,
  type SourceData,
} from '../domain/sources/source-data.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import { LiveTelemetryFeed } from './live-telemetry-feed.js';

function makeLiveFrame(id: string, visible = true): SourceData {
  return {
    id,
    name: `Mic ${id}`,
    kind: 'measurement',
    color: '#38bdf8',
    visible,
    active: true,
    gainOffsetDb: 0,
    delayOffsetMs: 0,
    invertPolarity: false,
    notes: '',
    createdAt: '',
    sampleRate: 48000,
    freqData: createEmptyFrequencyDomainData(65, 48000),
    timeData: createEmptyTimeDomainData(128, 48000),
  };
}

function makeTrack(id: string, frequencyHz: number): DetectedFeedbackTrack {
  return {
    id,
    slotId: 'live-1',
    slotName: 'FOH',
    slotColor: '#38bdf8',
    frequencyHz,
    isoBandHz: frequencyHz,
    isoBandLabel: `${frequencyHz} Hz`,
    musicalNote: 'A4',
    peakLevelDb: -12,
    prominenceDb: 14,
    estimatedQ: 16,
    durationMs: 300,
    firstDetectedAt: '12:00:00',
    latchRemainingRatio: 1,
    state: 'feedback',
  };
}

describe('LiveTelemetryFeed', () => {
  it('applies standalone visibility overrides unless trustFrameVisibility is enabled', () => {
    const feed = new LiveTelemetryFeed();
    feed.setStandaloneLiveVisibility('live-1', false);
    expect(feed.getLiveSourceVisible('live-1')).toBe(false);

    feed.setLiveFrames([makeLiveFrame('live-1', true)]);
    expect(feed.getLiveSource('live-1')?.visible).toBe(false);

    // Authoritative slot visibility overrides previous standalone visibility
    feed.setLiveFrames([makeLiveFrame('live-1', true)], undefined, {
      trustFrameVisibility: true,
    });
    expect(feed.getLiveSource('live-1')?.visible).toBe(true);
  });

  it('merges slot and mixer-only feedback tracks into ring log and clears cleanly', () => {
    const feed = new LiveTelemetryFeed();
    const frame = {
      ...makeLiveFrame('live-1', true),
      feedbackTracks: [makeTrack('slot-ring', 1000)],
    };
    feed.setLiveFrames([frame], [makeTrack('mixer-ring', 2500)]);

    expect(feed.getMixerOnlyFeedbackTracks()).toHaveLength(1);
    expect(feed.getFeedbackRingLog().map((t) => t.id)).toEqual(
      expect.arrayContaining(['slot-ring', 'mixer-ring']),
    );

    expect(feed.clearFeedbackRingLog()).toBe(true);
    expect(feed.clearFeedbackRingLog()).toBe(false);
    expect(feed.getFeedbackRingLog()).toHaveLength(0);
  });
});
