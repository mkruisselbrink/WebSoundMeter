// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared styles for `<wsm-chart-panel>`, `<wsm-chart-header>`, and `<wsm-chart-column>`.
 */

import { sbusChartPanelStyles } from 'stagebus/charts';
import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';

/** Styles applied to `<wsm-chart-panel>` in addition to `sbusChartPanelStyles`. */
export const wsmChartPanelCss = [
  sbusChartPanelStyles,
  css`
    :host {
      min-height: 190px;
      border-radius: 8px;
      container-type: inline-size;
    }

    wsm-chart-header {
      display: block;
      flex-shrink: 0;
    }
  `,
];

/** Styles applied to `<wsm-chart-header>`. */
export const wsmChartHeaderCss = [
  sbusTokensCss,
  sbusControlsCss,
  css`
    :host {
      display: block;
      container-type: inline-size;
      --wsm-spl-legend-color: #38bdf8;
    }

    .chart-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 32px;
      height: auto;
      padding: 4px 8px;
      gap: 6px;
      background: var(--_sbus-bg-header, #0f172a);
      border-bottom: 1px solid var(--_sbus-border-subtle, #1e293b);
    }

    .header-left,
    .header-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .header-left {
      min-width: 0;
      flex-wrap: nowrap;
    }

    .header-right {
      flex-shrink: 0;
    }

    .header-left select {
      max-width: 100%;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .header-check {
      display: flex;
      align-items: center;
      gap: 3px;
      cursor: pointer;
    }

    .header-center {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }

    .header-center .label-muted {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .spl-trace-legend {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 3px 10px;
      background: var(--_sbus-bg-header, #0f172a);
      border-bottom: 1px solid var(--_sbus-border-subtle, #1e293b);
      font-family: var(--_sbus-font-mono, monospace);
      font-size: 10px;
      color: var(--_sbus-text-muted, #94a3b8);
    }

    .spl-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
    }

    .spl-legend-swatch {
      display: inline-block;
      width: 16px;
      height: 0;
      border-top: 2px solid var(--wsm-spl-legend-color, #38bdf8);
    }

    .spl-legend-swatch.thick {
      border-top-width: 2.5px;
    }

    .spl-legend-swatch.dashed {
      border-top-style: dashed;
    }

    .spl-legend-swatch.dotted {
      border-top-style: dotted;
    }

    .spl-legend-swatch.thin {
      border-top-width: 1.5px;
      opacity: 0.72;
    }

    @container (max-width: 720px) {
      .header-center {
        display: none;
      }
    }

    @media (pointer: coarse) {
      .header-center {
        display: none;
      }
    }

    @container (max-width: 520px) {
      .chart-header {
        flex-wrap: wrap;
        row-gap: 4px;
        overflow-x: visible;
      }

      .header-left {
        display: contents;
      }

      .header-right {
        margin-left: auto;
        flex-shrink: 0;
      }
    }
  `,
];

/** Styles applied to `<wsm-chart-column>`. */
export const wsmChartColumnCss = css`
  :host {
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: 8px;
    padding: 8px;
    min-width: 0;
    min-height: 0;
    box-sizing: border-box;
  }

  :host([compact]) {
    gap: 0;
    padding: 0;
  }
`;
