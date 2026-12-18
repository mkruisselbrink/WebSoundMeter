// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared styles for `<wsm-topbar>` and its child groups (`<wsm-input-routing>`,
 * `<wsm-generator>`, `<wsm-spl-meter>`).
 */

import { sbusControlsCss, sbusTokensCss, sbusTopbarCss } from 'stagebus/ui/styles';
import { css } from 'lit';

/** Styles shared across topbar region components. */
const wsmTopbarSharedRules = css`
  * {
    box-sizing: border-box;
  }

  wsm-input-routing,
  wsm-generator,
  wsm-spl-meter {
    display: inline-flex;
    align-items: center;
  }

  .wsm-pause-pill {
    inline-size: 66px;
  }

  .wsm-pause-pill[aria-pressed='true'] {
    inline-size: auto;
    min-inline-size: 74px;
    padding-inline: 8px;
  }

  .wsm-pause-pill.sbus-tb-paused,
  .wsm-transport-split > .wsm-pause-pill.sbus-tb-paused[aria-pressed='true'] {
    background: rgba(245, 158, 11, 0.22);
    border-color: #f59e0b;
    color: #fbbf24;
  }

  .wsm-stop-btn {
    padding: 0 6px;
    min-inline-size: 26px;
  }

  .wsm-popover-full-btn {
    inline-size: 100%;
    justify-content: center;
    margin-top: 2px;
  }

  .wsm-io-pill {
    flex: 0 1 auto;
    min-inline-size: 68px;
    max-inline-size: 300px;
    overflow: hidden;
  }

  .wsm-io-pill > svg {
    flex-shrink: 0;
  }

  .wsm-io-pill .sbus-pill-val {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wsm-io-ref-tag {
    flex-shrink: 0;
    white-space: nowrap;
    color: var(--_sbus-text-secondary);
    font-size: 11px;
  }

  .wsm-gen-toggle-btn {
    inline-size: 68px;
  }

  .spl-show-inline {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  .wsm-lcd-v-5 {
    inline-size: 5.2ch;
  }

  .wsm-lcd-v-7 {
    inline-size: 7.4ch;
  }

  .wsm-lcd-v-9 {
    inline-size: 8.6ch;
  }

  .sbus-lcd.disconnected {
    opacity: 0.55;
  }

  .sbus-lcd.disconnected .sbus-lcd-primary {
    color: var(--_sbus-text-muted);
  }

  @container topbar (max-width: 1579px) {
    .wsm-io-pill {
      max-inline-size: 196px;
    }
  }

  @container topbar (max-width: 1379px) {
    .wsm-io-pill {
      max-inline-size: 172px;
    }
  }

  @container topbar (max-width: 1219px) {
    .wsm-pause-pill:not([aria-pressed='true']) {
      inline-size: 30px;
    }
    .wsm-io-pill {
      max-inline-size: 140px;
    }
  }

  @container topbar (max-width: 1019px) {
    .wsm-io-pill {
      max-inline-size: 112px;
    }
    .wsm-transport-split + .wsm-io-pill {
      max-inline-size: 98px;
    }
    .wsm-stop-btn {
      padding: 0 5px;
      min-inline-size: 24px;
    }
    .wsm-gen-toggle-btn {
      inline-size: 52px;
    }
    .spl-show-inline {
      gap: 4px;
    }
  }

  @container topbar (max-width: 779px) {
    .wsm-io-pill > svg:first-child {
      display: none;
    }
    .wsm-io-pill {
      max-inline-size: 104px;
    }
    .wsm-transport-split + .wsm-io-pill {
      max-inline-size: 86px;
    }
  }

  @container topbar (max-width: 739px) {
    .wsm-pause-pill[aria-pressed='true'] {
      min-inline-size: 30px;
      padding-inline: 6px;
    }
    .wsm-gen-toggle-btn {
      inline-size: 28px;
      padding-inline: 5px;
    }
    .wsm-pause-pill .sbus-hide-below-narrow,
    .wsm-gen-toggle-btn .sbus-hide-below-narrow {
      display: none;
    }
  }

  @media (pointer: coarse) {
    .wsm-pause-pill {
      inline-size: 70px;
    }

    @container topbar (max-width: 1219px) {
      .wsm-pause-pill:not([aria-pressed='true']) {
        inline-size: 34px;
      }
    }
  }
`;

/** Styles applied to the outer `<wsm-topbar>` shell custom element. */
export const wsmTopbarCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusTopbarCss,
  css`
    :host {
      display: block;
      width: 100%;
      flex-shrink: 0;
      box-sizing: border-box;
    }
  `,
  wsmTopbarSharedRules,
];

/** Styles applied to child custom elements (`<wsm-input-routing>`, `<wsm-generator>`, `<wsm-spl-meter>`). */
export const wsmTopbarGroupCss = [
  sbusTokensCss,
  sbusControlsCss,
  sbusTopbarCss,
  css`
    :host {
      display: inline-flex;
      align-items: center;
      flex: 0 1 auto;
      min-width: 0;
      box-sizing: border-box;
    }
  `,
  wsmTopbarSharedRules,
];
