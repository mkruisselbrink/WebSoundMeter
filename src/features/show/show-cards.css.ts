// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Show Mode CSS module for Live Mics & SPL Watch cards and gain/calibration controls.
 */

import { css } from 'lit';
import { wsmRingLogCss } from '../../shared-ui/ring-log.css.js';

/** Styles specific to Live Show microphone watch cards and channel routing controls. */
export const wsmShowCardsCss = css`
  select {
    overflow: hidden;
    text-overflow: ellipsis;
    padding-inline-end: 26px;
  }

  .show-mic-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .show-mic-row {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px 8px;
    background: var(--_sbus-bg-header);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
    font-size: 12px;
    cursor: pointer;
  }

  .show-mic-row.selected {
    border-color: var(--_sbus-accent-bright);
    background: var(--_sbus-accent-bg);
  }

  .show-mic-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .show-mic-spl-badge {
    font-family: var(--_sbus-font-mono, monospace);
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    color: var(--_sbus-text-secondary);
    font-weight: 600;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .show-mic-spl-badge.silent {
    color: var(--_sbus-text-muted);
  }

  .show-mic-spl-badge.warn {
    color: #fbbf24;
  }

  .show-mic-spl-badge.limit {
    color: #f87171;
  }

  .show-mic-bottom {
    display: grid;
    grid-template-columns: 62px minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    font-size: 11px;
  }

  .show-mic-bottom > select {
    width: 100%;
    min-width: 0;
  }

  .show-channel-selects {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    min-width: 0;
  }

  .show-channel-selects > select {
    width: 100%;
    min-width: 0;
  }

  .show-gain-cal-controls {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    justify-content: space-between;
    min-width: 0;
  }

  .show-mini-num {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 10px;
    color: #94a3b8;
  }

  .show-mini-num input[type='number'] {
    width: 52px;
    padding: 2px 4px;
    font-size: 11px;
  }

  .show-card-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .show-limits-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .show-mic-right {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .show-sim-preset-select {
    flex: 1;
    min-width: 0;
  }

  .show-cal-btn {
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-accent-bright);
    flex-shrink: 0;
  }

  @media (pointer: coarse) {
    .show-mic-row {
      padding: 9px 10px;
      gap: 8px;
    }

    .show-mic-row input[type='checkbox'] {
      inline-size: 20px;
      block-size: 20px;
    }

    .show-mini-num input[type='number'] {
      width: 68px;
      min-block-size: 38px;
      padding: 6px 8px;
      font-size: 13px;
    }

    .show-cal-btn {
      min-block-size: 38px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
    }
  }
`;

/** Combined Show cards and Ring Log stylesheet array for Show Mode containers. */
export const wsmShowAndRingLogCss = [wsmRingLogCss, wsmShowCardsCss];
