// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared CSS styles for `<wsm-tuning-sidebar>`.
 */

import { sbusControlsCss, sbusPanelsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';
import { wsmRingLogCss } from '../../shared-ui/ring-log.css.js';

/** Stylesheet array for `<wsm-tuning-sidebar>`. */
export const wsmTuningSidebarCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  sbusPopoverCss,
  wsmRingLogCss,
  css`
    :host {
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      min-height: 0;
      box-sizing: border-box;
    }

    * {
      box-sizing: border-box;
    }

    .sidebar {
      width: 340px;
      flex: 1;
      min-height: 0;
      background: var(--_sbus-bg-header, #0f172a);
      border-left: 1px solid var(--_sbus-border-subtle, #1e293b);
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: var(--_sbus-border-strong, #334155) transparent;
      padding: 10px;
    }

    .wsm-tree-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }

    .wsm-frd-file-input {
      display: none;
    }

    @media (max-width: 980px) {
      .sidebar {
        width: 280px;
      }
    }

    .wsm-inline-error {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-top: 6px;
      padding: 6px 8px;
      border-radius: var(--_sbus-radius-sm, 4px);
      background: rgba(239, 68, 68, 0.16);
      border: 1px solid #ef4444;
      color: #fecaca;
      font-size: 11px;
      line-height: 1.35;
    }
  `,
];
