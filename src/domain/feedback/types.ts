// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain types and constants for acoustic feedback detection and ring-log metadata.
 */

/** Maximum concurrent active feedback tracks retained per measurement slot. */
export const MAX_ACTIVE_TRACKS_PER_SLOT = 6;
/** Maximum visible feedback callout flags rendered on spectrum overlays. */
export const MAX_VISIBLE_CALLOUT_FLAGS = 8;
/** Maximum historical ring log entries retained in the UI log. */
export const MAX_RING_LOG_ENTRIES = 50;
/** Default hold duration in milliseconds before a latched feedback track expires. */
export const DEFAULT_LATCH_DURATION_MS = 5000;

/** Sensitivity preset mode for the feedback detector. */
export type FeedbackSensitivityMode = 'off' | 'foh-normal' | 'monitor-sensitive' | 'custom';

/** Strategy governing how the Reference spectrum interacts with feedback detection. */
export type FeedbackReferenceMode = 'closed-loop-mix' | 'playback-veto' | 'ignore';

/** Classification of whether a feedback loop appears in the mix bus or only on stage. */
export type FeedbackLoopLocation = 'in-mix' | 'stage-only';

/** Lifecycle state of a tracked feedback frequency. */
export type FeedbackTrackState = 'ringing' | 'feedback' | 'latched';

/** Attributed mixer input channel and confidence score for a detected feedback track. */
export interface FeedbackCulpritAttribution {
  readonly channelIndex: number;
  readonly channelName: string;
  readonly confidencePct: number;
  readonly runnerUpLabel?: string;
}

/** Threshold and gating parameters defining a feedback sensitivity profile. */
export interface FeedbackThresholdProfile {
  readonly ringingProminenceDb: number;
  readonly feedbackProminenceDb: number;
  readonly minQ: number;
  readonly onsetFrames: number;
  readonly maxCrestFactorDb: number;
  readonly maxPitchStdCents: number;
  readonly minPhaseCoherence: number;
  readonly noiseGateDbFs: number;
  readonly refRejectionEnabled: boolean;
  readonly harmonicVetoEnabled: boolean;
  readonly latchDurationMs: number;
}

/** Public metadata and live telemetry for a tracked ringing or feedback frequency. */
export interface DetectedFeedbackTrack {
  readonly id: string;
  readonly slotId: string;
  readonly slotName: string;
  readonly slotColor: string;
  readonly state: FeedbackTrackState;
  readonly frequencyHz: number;
  readonly isoBandHz: number;
  readonly isoBandLabel: string;
  readonly musicalNote: string;
  readonly prominenceDb: number;
  readonly peakLevelDb: number;
  readonly estimatedQ: number;
  readonly durationMs: number;
  readonly firstDetectedAt: string;
  readonly latchRemainingRatio: number;
  /** Whether the ring is also present in the Reference mix bus ('in-mix') or only on stage/room ('stage-only') */
  readonly loopLocation?: FeedbackLoopLocation;
  /** Pinpointed mixer input channel driving the feedback loop when Mixer Input Watch is active */
  readonly culprit?: FeedbackCulpritAttribution;
  /** Optional Virtual EQ routing key (e.g. 'mixer-ch-13' for per-culprit channel strip cheat-sheets) */
  readonly notchTargetKey?: string;
  readonly notchTargetLabel?: string;
}
