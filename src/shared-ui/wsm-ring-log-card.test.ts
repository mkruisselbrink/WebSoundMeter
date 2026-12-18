// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import './wsm-ring-log-card.js';
import type { WsmRingLogCard } from './wsm-ring-log-card.js';

describe('WsmRingLogCard', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders empty state and disables Clear when no feedback tracks exist', async () => {
    const el = document.createElement('wsm-ring-log-card') as WsmRingLogCard;
    document.body.appendChild(el);
    await el.updateComplete;

    expect(el.shadowRoot?.querySelector('[data-testid="empty-ring-log"]')).not.toBeNull();
    const clearBtn = el.shadowRoot?.querySelector(
      '[data-testid="btn-clear-ring-log"]',
    ) as HTMLButtonElement | null;
    expect(clearBtn?.disabled).toBe(true);
  });

  it('renders tracks, culprit pills, notch confirmation banner, and emits events', async () => {
    const el = document.createElement('wsm-ring-log-card') as WsmRingLogCard;
    const track: DetectedFeedbackTrack = {
      id: 'track-1',
      slotId: 'live-1',
      slotName: 'FOH Mic',
      slotColor: '#38bdf8',
      frequencyHz: 2480,
      isoBandHz: 2500,
      isoBandLabel: '2.5 kHz',
      musicalNote: 'Eb7',
      peakLevelDb: -10,
      prominenceDb: 15.2,
      estimatedQ: 24,
      durationMs: 700,
      firstDetectedAt: '12:00:00',
      latchRemainingRatio: 1,
      state: 'feedback',
      loopLocation: 'in-mix',
      culprit: {
        channelIndex: 1,
        channelName: 'Stage Vox 2',
        confidencePct: 92,
      },
    };
    el.feedbackRingLog = [track];
    el.lastNotchConfirmation = { eqId: 'eq-1', summary: 'Notch EQ: 2.48 kHz · -6 dB · Q 24' };

    const onNotch = vi.fn();
    const onClear = vi.fn();
    const onViewEq = vi.fn();
    const onDismiss = vi.fn();
    el.addEventListener('apply-feedback-notch', (e) => onNotch((e as CustomEvent).detail));
    el.addEventListener('clear-ring-log', onClear);
    el.addEventListener('view-eq-in-tuning', (e) => onViewEq((e as CustomEvent).detail));
    el.addEventListener('dismiss-notch-confirmation', onDismiss);

    document.body.appendChild(el);
    await el.updateComplete;

    const row = el.shadowRoot?.querySelector('[data-testid="ring-log-item-track-1"]');
    expect(row?.textContent).toContain('2.48 kHz');
    expect(row?.textContent).toContain('Stage Vox 2');

    (
      el.shadowRoot?.querySelector('[data-testid="btn-notch-eq-track-1"]') as HTMLButtonElement
    ).click();
    (
      el.shadowRoot?.querySelector('[data-testid="btn-clear-ring-log"]') as HTMLButtonElement
    ).click();
    (
      el.shadowRoot?.querySelector(
        '[data-testid="notch-confirm-banner"] button',
      ) as HTMLButtonElement
    ).click();
    (
      el.shadowRoot?.querySelector(
        '[data-testid="notch-confirm-banner"] button[aria-label="Dismiss notch confirmation"]',
      ) as HTMLButtonElement
    ).click();

    expect(onNotch).toHaveBeenCalledWith({ track });
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onViewEq).toHaveBeenCalledWith({ eqId: 'eq-1' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
