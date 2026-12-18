// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure tab navigation and ring priority helpers for `<wsm-mobile-show-deck>`.
 */

import type { DetectedFeedbackTrack } from '../../dsp/feedback-detector.js';

/** Active tab identifier in the handheld phone Show deck. */
export type MobileShowTab = 'rta' | 'history' | 'rings' | 'mics';

const MOBILE_SHOW_TAB_ORDER: readonly MobileShowTab[] = ['rta', 'history', 'rings', 'mics'];

/** Resolves the next handheld Show tab for ArrowLeft, ArrowRight, Home, or End key presses. */
export function nextMobileShowTabByKey(current: MobileShowTab, key: string): MobileShowTab | null {
  const idx = MOBILE_SHOW_TAB_ORDER.indexOf(current);
  if (idx < 0) return null;
  if (key === 'ArrowRight') {
    return MOBILE_SHOW_TAB_ORDER[(idx + 1) % MOBILE_SHOW_TAB_ORDER.length];
  }
  if (key === 'ArrowLeft') {
    return MOBILE_SHOW_TAB_ORDER[
      (idx - 1 + MOBILE_SHOW_TAB_ORDER.length) % MOBILE_SHOW_TAB_ORDER.length
    ];
  }
  if (key === 'Home') {
    return MOBILE_SHOW_TAB_ORDER[0];
  }
  if (key === 'End') {
    return MOBILE_SHOW_TAB_ORDER[MOBILE_SHOW_TAB_ORDER.length - 1];
  }
  return null;
}

/** Picks the highest-priority active feedback or ringing track for the mobile alert banner. */
export function pickPrimaryActiveRing(
  feedbackRingLog: readonly DetectedFeedbackTrack[],
): DetectedFeedbackTrack | null {
  let best: DetectedFeedbackTrack | null = null;
  for (const track of feedbackRingLog) {
    if (track.state !== 'feedback' && track.state !== 'ringing') continue;
    if (!best) {
      best = track;
      continue;
    }
    const currCrit = track.state === 'feedback' ? 1 : 0;
    const bestCrit = best.state === 'feedback' ? 1 : 0;
    if (currCrit > bestCrit || (currCrit === bestCrit && track.prominenceDb > best.prominenceDb)) {
      best = track;
    }
  }
  return best;
}
