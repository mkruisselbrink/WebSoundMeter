// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared CSS styles for `<wsm-mixer-watch-modal>`, `<wsm-patch-presets>`,
 * and `<wsm-mixer-channel-grid>`.
 */

import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';

/** Styles shared across Mixer Watch modal and subcomponents. */
export const wsmMixerWatchModalCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  css`
    :host {
      display: contents;
    }

    * {
      box-sizing: border-box;
    }

    .label-muted {
      color: #94a3b8;
      font-size: 10px;
      text-transform: uppercase;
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

    .mixer-watch-modal-content {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .mixer-watch-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      background: var(--_sbus-bg-elevated);
      border: 1px solid var(--_sbus-border-card);
      border-radius: var(--_sbus-radius-md, 4px);
    }

    .mixer-watch-enable-group {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12.5px;
      color: var(--_sbus-text-primary);
    }

    .mixer-watch-status-pill {
      font-size: 10.5px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: var(--_sbus-radius-sm, 3px);
      background: var(--_sbus-bg-input);
      color: var(--_sbus-text-muted);
      font-family: var(--_sbus-font-mono, monospace);
      white-space: nowrap;
    }

    .mixer-watch-status-pill.active {
      background: rgba(16, 185, 129, 0.2);
      border: 1px solid #10b981;
      color: #34d399;
    }

    .mixer-watch-notice {
      padding: 6px 8px;
      border-radius: 5px;
      background: rgba(245, 158, 11, 0.16);
      border: 1px solid #f59e0b;
      color: #fef3c7;
      font-size: 11px;
    }

    .mixer-watch-xy-grid {
      margin-top: 4px;
    }

    .mixer-preset-select-row {
      display: flex;
      gap: 4px;
    }

    .mixer-preset-select {
      flex: 1;
      min-width: 0;
    }

    .mixer-save-label {
      white-space: nowrap;
    }

    .mixer-preset-save-form {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      background: var(--_sbus-bg-header);
      border: 1px solid var(--_sbus-border-subtle);
      border-radius: var(--_sbus-radius-md, 4px);
    }

    .mixer-preset-save-form input[type='text'] {
      flex: 1;
      min-width: 0;
    }

    .mixer-channel-matrix-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--_sbus-border-subtle);
    }

    .mixer-matrix-legend-col {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .mixer-batch-btns {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .mixer-led-legend {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 10px;
      color: var(--_sbus-text-muted);
    }

    .mixer-led-legend > span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .mixer-channel-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px 8px;
      max-height: 304px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: var(--_sbus-border-strong, #334155) transparent;
      padding: 8px 6px;
      background: var(--_sbus-bg-input);
      border: 1px solid var(--_sbus-border-subtle);
      border-radius: var(--_sbus-radius-md, 4px);
    }

    .mixer-modal-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--_sbus-border-subtle);
    }

    @media (max-width: 560px) {
      .mixer-channel-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .mixer-ch-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 6px;
      border-radius: var(--_sbus-radius-sm, 3px);
      background: var(--_sbus-bg-header);
      border: 1px solid var(--_sbus-border-subtle);
      min-width: 0;
    }

    .mixer-ch-row.watched {
      border-color: var(--_sbus-success);
      background: var(--_sbus-success-bg);
    }

    .mixer-ch-num {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--_sbus-text-muted);
      width: 44px;
      white-space: nowrap;
      flex-shrink: 0;
      font-family: var(--_sbus-font-mono, monospace);
      cursor: pointer;
    }

    .mixer-ch-led {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--_sbus-bg-elevated);
      border: 1px solid var(--_sbus-border-strong);
      flex-shrink: 0;
    }

    .mixer-ch-led.sig {
      background: #10b981;
      border-color: #34d399;
      box-shadow: 0 0 5px rgba(16, 185, 129, 0.7);
    }

    .mixer-ch-led.hot {
      background: #f59e0b;
      border-color: #fbbf24;
      box-shadow: 0 0 6px rgba(245, 158, 11, 0.8);
    }

    .mixer-ch-name-input {
      flex: 1;
      min-width: 0;
      padding: 2px 6px;
      font-size: 11px;
    }
  `,
];
