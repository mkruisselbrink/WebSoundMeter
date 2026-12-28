// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Root shell CSS styles for `<web-sound-meter-app>`.
 */

import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';

/**
 * Top-level layout styles for `<web-sound-meter-app>`, covering strictly the root viewport
 * shell, audio status banner, chart stack column, and Tablet Portrait Show split-deck grid.
 * Region-specific styles live inside `<wsm-topbar>`, `<wsm-tuning-sidebar>`,
 * `<wsm-show-sidebar>`, `<wsm-mobile-show-deck>`, and `<wsm-mixer-watch-modal>`.
 */
export const appShellStyles = [
  sbusTokensCss,
  sbusControlsCss,
  css`
    :host {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-height: 0;
      background: var(--_sbus-bg-app, #060911);
      color: var(--_sbus-text-primary, #f8fafc);
      font-family: var(--_sbus-font-sans, system-ui, sans-serif);
      overflow: hidden;
      box-sizing: border-box;
    }

    * {
      box-sizing: border-box;
    }

    .wsm-banner-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .wsm-banner-btn {
      font-size: 11px;
      padding: 3px 8px;
    }

    .workspace {
      display: flex;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    .charts-column {
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 8px;
      padding: 8px;
      min-width: 0;
      min-height: 0;
    }

    /* Tablet Portrait (680px - 959px): Full-Width Charts Over 2-Column Show Control Deck */
    @media (max-width: 959px) and (min-width: 680px) {
      .workspace[data-mode='show'] {
        flex-direction: column;
      }

      .workspace[data-mode='show'] > .charts-column {
        flex: 1 1 56%;
        min-height: 250px;
      }

      .workspace[data-mode='show'] > wsm-show-sidebar,
      .workspace[data-mode='show'] > .show-loading-skeleton-sidebar,
      .workspace[data-mode='show'] > .show-sidebar-fallback {
        width: 100%;
        flex: 0 0 44%;
        max-height: 46%;
      }
    }

    .show-loading-skeleton {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      background: var(--_sbus-bg-panel, #0f172a);
      box-sizing: border-box;
    }

    .show-loading-skeleton-mobile {
      flex: 1;
      min-height: 0;
      justify-content: space-between;
    }

    .show-loading-skeleton-sidebar {
      width: 340px;
      flex-shrink: 0;
      border-left: 1px solid var(--_sbus-border-subtle, #1e293b);
    }

    .show-sidebar-fallback {
      width: 340px;
      flex-shrink: 0;
      padding: 12px;
      background: var(--_sbus-bg-panel, #0f172a);
      border-left: 1px solid var(--_sbus-border-subtle, #1e293b);
    }

    .show-mobile-fallback {
      flex: 1;
      padding: 16px;
    }

    .lazy-modal-fallback {
      position: fixed;
      inset: 52px 16px auto auto;
      z-index: 40;
      max-width: 360px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border-radius: var(--_sbus-radius-md, 6px);
      background: var(--_sbus-bg-panel, #0f172a);
      border: 1px solid var(--_sbus-border-subtle, #1e293b);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    }

    .lazy-modal-fallback-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--_sbus-text-secondary, #cbd5e1);
    }

    .skeleton-card {
      border-radius: var(--_sbus-radius-md, 6px);
      border: 1px solid var(--_sbus-border-subtle, #1e293b);
      background: rgba(15, 23, 42, 0.72);
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .skeleton-stage {
      flex: 1;
      min-height: 160px;
    }

    .skeleton-line {
      height: 12px;
      border-radius: 4px;
      background: linear-gradient(
        90deg,
        rgba(51, 65, 85, 0.45) 0%,
        rgba(71, 85, 105, 0.75) 50%,
        rgba(51, 65, 85, 0.45) 100%
      );
      background-size: 200% 100%;
    }

    .skeleton-line-lg {
      height: 26px;
      width: 55%;
    }

    .skeleton-line-md {
      height: 14px;
      width: 78%;
    }

    .skeleton-line-sm {
      height: 10px;
      width: 42%;
    }

    .skeleton-tabbar {
      height: 44px;
      border-radius: var(--_sbus-radius-md, 6px);
      border: 1px solid var(--_sbus-border-subtle, #1e293b);
      background: rgba(15, 23, 42, 0.72);
    }
  `,
];
