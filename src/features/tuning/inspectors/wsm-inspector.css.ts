// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared CSS styles for Tuning Mode inspector custom elements (`<wsm-live-inspector>`,
 * `<wsm-dbfs-meter-strip>`, `<wsm-calibration-selector>`, `<wsm-union-inspector>`,
 * `<wsm-stored-inspector>`).
 */

import { sbusControlsCss, sbusPanelsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';

/** Shared styles for Tuning inspector panels and subcontrols. */
export const wsmInspectorCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  sbusPopoverCss,
  css`
    :host {
      display: block;
      box-sizing: border-box;
    }

    * {
      box-sizing: border-box;
    }

    .wsm-insp-actions {
      display: flex;
      gap: 4px;
      flex-shrink: 0;
    }

    .wsm-btn-delete-gap {
      margin-inline-start: 4px;
    }

    .wsm-delay-est-readout {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .wsm-delay-est-val {
      color: var(--_sbus-text-primary);
    }

    .wsm-pol-inv {
      color: #f43f5e;
      font-weight: 700;
    }

    .wsm-btn-full-split {
      width: 100%;
      justify-content: space-between;
      overflow: hidden;
      gap: 6px;
    }

    .wsm-btn-label-ellipsis {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .wsm-btn-badge-nowrap {
      flex-shrink: 0;
      white-space: nowrap;
    }

    .wsm-cal-row {
      display: flex;
      gap: 4px;
      align-items: center;
    }

    .wsm-cal-select {
      flex: 1;
      min-width: 0;
    }

    .wsm-file-hidden {
      display: none;
    }

    .wsm-adv-toggle-field {
      margin-top: 4px;
    }

    .wsm-adv-chevron {
      display: inline-flex;
      align-items: center;
      transition: transform 0.15s ease;
    }

    .wsm-adv-chevron.open {
      transform: rotate(180deg);
    }

    .sim-banner {
      font-size: 10.5px;
      color: var(--_sbus-text-muted);
      line-height: 1.35;
      margin-top: 2px;
      padding: 4px 7px;
      background: var(--_sbus-bg-input);
      border-radius: var(--_sbus-radius-sm, 3px);
      border-left: 2px solid var(--_sbus-accent-bright);
    }

    .dbfs-meter-strip {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px 8px;
      background: var(--_sbus-bg-input);
      border: 1px solid var(--_sbus-border-subtle);
      border-radius: var(--_sbus-radius-md, 4px);
      font-family: var(--_sbus-font-mono, monospace);
      font-size: 10px;
      font-variant-numeric: tabular-nums;
    }

    .dbfs-meter-row {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr) 58px 34px;
      align-items: center;
      gap: 6px;
    }

    .dbfs-meter-label {
      color: var(--_sbus-text-muted);
      font-weight: 600;
    }

    .dbfs-meter-track {
      position: relative;
      height: 6px;
      background: var(--_sbus-bg-elevated);
      border-radius: 3px;
      overflow: hidden;
    }

    .dbfs-meter-fill {
      height: 100%;
      border-radius: 3px;
      transition: width 0.08s linear;
    }

    .dbfs-meter-peak {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--_sbus-text-primary);
      opacity: 0.85;
    }

    .dbfs-meter-val {
      text-align: right;
      color: var(--_sbus-text-secondary);
    }

    .dbfs-clip-badge {
      text-align: center;
      padding: 0 3px;
      border-radius: 3px;
      font-size: 9px;
      font-weight: 700;
      background: var(--_sbus-bg-elevated);
      color: var(--_sbus-text-muted);
    }

    .dbfs-clip-badge.clip {
      background: rgba(239, 68, 68, 0.25);
      border: 1px solid #ef4444;
      color: #f87171;
    }

    .dbfs-clip-badge.low {
      background: rgba(100, 116, 139, 0.2);
      color: var(--_sbus-text-muted);
    }

    .dbfs-meter-strip.disconnected {
      opacity: 0.55;
    }

    .union-source-checklist {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 160px;
      overflow-y: auto;
      padding: 4px 6px;
      background: var(--_sbus-bg-input);
      border: 1px solid var(--_sbus-border-subtle);
      border-radius: var(--_sbus-radius-sm, 3px);
    }

    .union-check-row {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: var(--_sbus-text-secondary);
      cursor: pointer;
      min-width: 0;
    }

    .union-check-row input[type='checkbox'] {
      width: auto;
      flex-shrink: 0;
      margin: 0;
    }

    .union-check-row .sbus-swatch {
      flex-shrink: 0;
    }

    .union-check-row .source-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
];
