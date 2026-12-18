// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared CSS module for Feedback Ring Log cards, culprit pills, notch banners, and utility classes.
 */

import { css } from 'lit';

/** Shared styles for Feedback Ring Log cards, severity badges, notch banners, and dot/banner utilities. */
export const wsmRingLogCss = css`
  .source-row-left {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  .source-color-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
    flex-shrink: 0;
  }

  .source-name {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 600;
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

  .label-muted {
    color: var(--_sbus-text-muted);
    font-size: 10px;
    text-transform: uppercase;
  }

  .notch-confirm-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-bottom: 6px;
    padding: 5px 8px;
    border-radius: var(--_sbus-radius-md, 4px);
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(52, 211, 153, 0.45);
    color: #a7f3d0;
    font-size: 10.5px;
    line-height: 1.3;
  }

  .notch-confirm-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .btn-notch-eq {
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-accent-bright);
    flex-shrink: 0;
  }

  .empty-ring-log {
    font-size: 11px;
    color: var(--_sbus-text-muted);
    padding: 8px 4px;
    text-align: center;
  }

  .ring-log-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 280px;
    overflow-y: auto;
  }

  .ring-log-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 6px 8px;
    background: var(--_sbus-bg-header);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
    font-size: 11px;
  }

  .ring-log-main {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  .ring-severity-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 700;
    flex-shrink: 0;
  }

  .ring-severity-badge.crit {
    background: rgba(239, 68, 68, 0.25);
    color: #f87171;
    border: 1px solid #ef4444;
  }

  .ring-severity-badge.warn {
    background: rgba(245, 158, 11, 0.22);
    color: #fbbf24;
    border: 1px solid #f59e0b;
  }

  .ring-severity-badge.hold {
    background: rgba(148, 163, 184, 0.16);
    color: #94a3b8;
    border: 1px solid #475569;
  }

  .ring-freq-title {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--_sbus-text-primary);
  }

  .ring-text-col {
    min-width: 0;
  }

  .ring-iso-tag {
    font-size: 10px;
    padding: 0 4px;
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--_sbus-bg-elevated);
    color: var(--_sbus-accent-bright);
    font-family: var(--_sbus-font-mono, monospace);
  }

  .ring-loop-tag {
    font-size: 9.5px;
    padding: 0 4px;
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--_sbus-info-bg);
    color: var(--_sbus-info);
    border: 1px solid var(--_sbus-border-strong);
  }

  .ring-culprit-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    margin: 2px 0;
  }

  .ring-culprit-pill {
    font-size: 10.5px;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(16, 185, 129, 0.18);
    border: 1px solid rgba(52, 211, 153, 0.45);
    color: #6ee7b7;
  }

  .ring-runner-up {
    font-size: 9.5px;
    color: #94a3b8;
  }

  .ring-meta-line {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    color: #94a3b8;
    font-size: 10px;
  }

  .ring-source-line {
    font-size: 10px;
    margin-top: 1px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (pointer: coarse) {
    .btn-notch-eq {
      min-block-size: 38px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
    }
  }
`;
