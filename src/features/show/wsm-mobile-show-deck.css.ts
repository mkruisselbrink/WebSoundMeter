// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Stylesheet array for `<wsm-mobile-show-deck>`.
 */

import { sbusControlsCss, sbusPanelsCss, sbusTokensCss, sbusTopbarCss } from 'stagebus/ui/styles';
import { css } from 'lit';
import { wsmShowAndRingLogCss } from './show-cards.css.js';

/** Handheld phone Show Mode CSS covering hero scoreboard, alert banner, stage, and thumb tabs. */
export const wsmMobileShowDeckCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  sbusTopbarCss,
  wsmShowAndRingLogCss,
  css`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      box-sizing: border-box;
    }

    * {
      box-sizing: border-box;
    }

    .mobile-show-shell {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      background: var(--_sbus-bg-app, #060911);
    }

    .mobile-spl-hero {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 8px 8px 4px;
      padding: 10px 12px;
      background: var(--_sbus-bg-panel);
      border: 1px solid var(--_sbus-border-subtle);
      border-radius: var(--_sbus-radius-lg, 6px);
      flex-shrink: 0;
    }

    .mobile-spl-hero.alert-warn {
      border-color: #f59e0b;
      background: rgba(245, 158, 11, 0.11);
    }

    .mobile-spl-hero.alert-limit {
      border-color: #ef4444;
      background: rgba(239, 68, 68, 0.15);
    }

    .mobile-spl-hero-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }

    .mobile-spl-hero-reading {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .mobile-spl-hero-value {
      font-family: var(--_sbus-font-mono, monospace);
      font-variant-numeric: tabular-nums;
      font-size: 28px;
      line-height: 1.08;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--_sbus-accent-bright);
      white-space: nowrap;
    }

    .mobile-spl-hero.alert-warn .mobile-spl-hero-value {
      color: #fbbf24;
    }

    .mobile-spl-hero.alert-limit .mobile-spl-hero-value {
      color: #f87171;
    }

    .mobile-spl-mic-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: #cbd5e1;
      min-width: 0;
    }

    .mobile-spl-mic-tag > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .mobile-wake-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(52, 211, 153, 0.35);
      color: #34d399;
      flex-shrink: 0;
    }

    .mobile-spl-hero-actions {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      flex-shrink: 0;
    }

    .mobile-spl-weight-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-block-size: 32px;
      padding: 4px 10px;
      background: var(--_sbus-bg-elevated);
      border: 1px solid var(--_sbus-border-strong);
      border-radius: var(--_sbus-radius-md, 4px);
      font-size: 11.5px;
      font-weight: 600;
      color: var(--_sbus-text-primary);
      cursor: pointer;
    }

    .mobile-spl-kpi-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      padding-top: 7px;
      border-top: 1px solid var(--_sbus-border-subtle);
      font-family: var(--_sbus-font-mono, monospace);
      font-variant-numeric: tabular-nums;
    }

    .mobile-spl-kpi {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .mobile-spl-kpi span {
      font-family: var(--_sbus-font-sans, sans-serif);
      font-size: 9.5px;
      font-weight: 600;
      text-transform: uppercase;
      color: #94a3b8;
    }

    .mobile-spl-kpi strong {
      font-size: 12px;
      color: #f8fafc;
      white-space: nowrap;
    }

    .mobile-ring-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin: 2px 8px 4px;
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid #f59e0b;
      flex-shrink: 0;
    }

    .mobile-ring-banner.crit {
      background: rgba(239, 68, 68, 0.18);
      border-color: #ef4444;
    }

    .mobile-ring-banner-jump {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      padding: 2px 4px;
      border: 0;
      background: transparent;
      text-align: left;
      cursor: pointer;
      color: inherit;
    }

    .mobile-ring-banner-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      font-size: 11px;
      color: #cbd5e1;
    }

    .mobile-ring-banner-text strong {
      font-size: 12.5px;
      color: #ffffff;
    }

    .mobile-show-stage {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      padding: 4px 8px 8px;
      overflow: hidden;
    }

    .mobile-show-stage > wsm-chart-column,
    .mobile-show-stage > wsm-chart-panel {
      min-height: 0;
    }

    .mobile-show-scroll-pane {
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding-bottom: 8px;
      scroll-padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px));
    }

    .mobile-show-scroll-pane > wsm-live-mics-card,
    .mobile-show-scroll-pane > wsm-show-limits-card,
    .mobile-show-scroll-pane > wsm-ring-log-card {
      display: block;
      margin-bottom: 0;
    }

    .mobile-show-scroll-pane > wsm-ring-log-card {
      --wsm-ring-log-max-height: none;
      border-top: 0;
      padding-top: 0;
    }

    .mobile-show-tablist {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      background: var(--_sbus-bg-panel);
      border-top: 1px solid var(--_sbus-border-subtle);
      padding-inline: max(4px, env(safe-area-inset-left, 0px))
        max(4px, env(safe-area-inset-right, 0px));
      padding-bottom: max(4px, env(safe-area-inset-bottom, 0px));
      flex-shrink: 0;
    }

    @media (display-mode: standalone) and (pointer: coarse) {
      .mobile-show-tablist {
        padding-bottom: max(24px, env(safe-area-inset-bottom, 0px));
      }
    }

    .mobile-show-tablist > [role='tab'] {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-block-size: 46px;
      padding: 8px 4px;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: #94a3b8;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
    }

    .mobile-show-tablist > [role='tab'][aria-selected='true'] {
      color: var(--_sbus-accent-bright);
      background: var(--_sbus-accent-bg);
    }

    .mobile-show-tablist > [role='tab'][aria-selected='true']::before {
      content: '';
      position: absolute;
      inset: 0 10px auto 10px;
      border-block-start: 3px solid var(--_sbus-accent-bright);
    }

    .mobile-tab-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-inline-size: 18px;
      padding: 0 5px;
      border-radius: 999px;
      font-family: var(--_sbus-font-mono, monospace);
      font-size: 10.5px;
      background: var(--_sbus-bg-elevated);
      color: var(--_sbus-text-secondary);
    }

    .mobile-tab-count.active-ring {
      background: #ef4444;
      color: #ffffff;
    }
  `,
];
