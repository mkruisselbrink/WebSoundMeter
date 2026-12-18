// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Stylesheets for `<wsm-show-sidebar>` and its Show Mode sidebar cards.
 */

import { sbusControlsCss, sbusPanelsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';
import { wsmShowAndRingLogCss } from './show-cards.css.js';

/** Host & panel CSS applied to Show card subcomponents (`<wsm-live-mics-card>`, `<wsm-show-limits-card>`). */
export const wsmShowCardHostCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  sbusPopoverCss,
  wsmShowAndRingLogCss,
  css`
    :host {
      display: block;
      box-sizing: border-box;
    }

    * {
      box-sizing: border-box;
    }

    :host > .sbus-form-section {
      margin-bottom: 0;
    }
  `,
];

/** Stylesheet array for `<wsm-show-sidebar>`, including Tablet Portrait 2-column grid layout. */
export const wsmShowSidebarCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  sbusPopoverCss,
  wsmShowAndRingLogCss,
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

    .sidebar.show-sidebar {
      width: 340px;
      flex: 1;
      min-height: 0;
      background: var(--_sbus-bg-header, #0f172a);
      border-left: 1px solid var(--_sbus-border-subtle, #1e293b);
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 10px;
      gap: 12px;
    }

    .sidebar.show-sidebar > wsm-live-mics-card,
    .sidebar.show-sidebar > wsm-ring-log-card,
    .sidebar.show-sidebar > wsm-show-limits-card {
      display: block;
      margin-bottom: 0;
    }

    /* Tablet Portrait (680px - 959px): Full-Width Charts Over 2-Column Show Control Deck */
    @media (max-width: 959px) and (min-width: 680px) {
      :host {
        width: 100%;
        height: 100%;
      }

      .sidebar.show-sidebar {
        width: 100%;
        border-left: 0;
        border-top: 1px solid var(--_sbus-border-subtle, #1e293b);
        display: grid;
        grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
        grid-auto-rows: min-content;
        align-items: start;
        gap: 10px;
        overflow-y: auto;
      }

      .sidebar.show-sidebar > wsm-live-mics-card {
        grid-column: 1;
        grid-row: 1 / span 2;
      }

      .sidebar.show-sidebar > wsm-ring-log-card {
        grid-column: 2;
        grid-row: 1;
        border-top: 0;
        padding-top: 0;
      }

      .sidebar.show-sidebar > wsm-show-limits-card {
        grid-column: 2;
        grid-row: 2;
      }
    }
  `,
];
