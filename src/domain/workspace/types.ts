// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain types and defaults for workspace layout, modes, plot types, and URL state.
 */

import type { MeterIntegrationTime, WeightingCurve } from '../spl/metering-types.js';

/** Identifier of a built-in synthetic acoustic rig preset. */
export type SimulatorPresetId =
  | 'flat-delayed'
  | 'pa-room-modes'
  | 'sub-top-misaligned'
  | 'comb-filtering'
  | 'noisy-crowd'
  | 'feedback-ring-demo';

/** Enumerated hardware audio input device descriptor. */
export interface AudioDeviceOption {
  readonly deviceId: string;
  readonly label: string;
}

/** Default idle duration in minutes before releasing paused OS microphone capture. */
export const DEFAULT_AUTO_RELEASE_MINUTES = 5;

/** Named stacked-chart layout preset identifiers across Tuning and Show modes. */
export type LayoutPreset =
  'tf-dual' | 'pa-triple' | 'rta-mix' | 'show-dual' | 'show-triple' | 'single';

/** Active application workspace mode (`tuning` or `show`). */
export type WorkspaceMode = 'tuning' | 'show';

/** Audio input source mode for the DSP worker (`'simulator'` or `'hardware'`). */
export type InputSourceMode = 'simulator' | 'hardware';

/** Supported acoustic and SPL history plot views in WebSoundMeter. */
export type PlotType =
  | 'magnitude'
  | 'phase'
  | 'rta'
  | 'coherence'
  | 'impulse'
  | 'etc'
  | 'step'
  | 'group-delay'
  | 'spl-history';

/** Serialized URL view configuration for layout, input mode, SPL meter, and selected source. */
export interface UrlViewState {
  readonly layoutPreset: LayoutPreset;
  readonly chartPlotTypes: PlotType[];
  readonly audioInputMode: InputSourceMode;
  readonly simulatorPreset: SimulatorPresetId;
  readonly splWeighting: WeightingCurve;
  readonly splTime: MeterIntegrationTime;
  readonly selectedSourceId: string;
  readonly workspaceMode?: WorkspaceMode;
}

/** Baseline URL view state used when query parameters are omitted or invalid. */
export const DEFAULT_URL_VIEW_STATE: UrlViewState = {
  layoutPreset: 'pa-triple',
  chartPlotTypes: ['magnitude', 'phase', 'impulse'],
  audioInputMode: 'simulator',
  simulatorPreset: 'pa-room-modes',
  splWeighting: 'A',
  splTime: 'Fast',
  selectedSourceId: 'live-measurement',
};
