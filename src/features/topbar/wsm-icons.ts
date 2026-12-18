// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Application-specific SVG brand and meter wave icons for WebSoundMeter.
 */

import { svg, type SVGTemplateResult } from 'lit';

/** Renders the WebSoundMeter brand mark SVG. */
export function renderWsmAppMarkSvg(): SVGTemplateResult {
  return svg`<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="22" height="22" rx="5" fill="#0f172a" stroke="#334155" stroke-width="1.5" />
    <path
      d="M3.5 13.2 C 6 13.2, 7.4 7.6, 10 9.1 C 12.6 10.6, 14 15.6, 16.6 12 C 18.6 9.2, 20 10.6, 20.5 11.6"
      fill="none"
      stroke="#38bdf8"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <circle cx="10" cy="9.1" r="1.6" fill="#060911" stroke="#38bdf8" stroke-width="1.2" />
    <circle cx="16.6" cy="12" r="1.6" fill="#060911" stroke="#10b981" stroke-width="1.2" />
  </svg>`;
}

/** Renders the Live Show mode meter wave icon SVG. */
export function renderMeterWaveIconSvg(): SVGTemplateResult {
  return svg`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <path d="M1.5 9.5H4L5.8 4L8.2 12.5L10.4 6.5L12 9.5H14.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}
