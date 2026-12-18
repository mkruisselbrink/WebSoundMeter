// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { appShellStyles } from '../../app/app-shell.css.js';
import type { AudioEngine } from '../../audio/audio-engine.js';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../../domain/sources/live-slot.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type {
  AudioSessionTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import type { WsmChartColumn } from '../../charts/wsm-chart-column.js';
import { SourceStore } from '../../state/source-store.js';
import { WsmMobileShowDeck } from './wsm-mobile-show-deck.js';

describe('WsmMobileShowDeck DOM & PWA standalone safe-area layout', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('guards the mobile Show tab bar and scroll pane against Android standalone bottom bar overlap', () => {
    const cssText = WsmMobileShowDeck.styles.map((s) => s.toString()).join('\n');
    expect(cssText).toContain('padding-bottom: max(4px, env(safe-area-inset-bottom, 0px))');
    expect(cssText).toContain('@media (display-mode: standalone) and (pointer: coarse)');
    expect(cssText).toContain('padding-bottom: max(24px, env(safe-area-inset-bottom, 0px))');
    expect(cssText).toContain(
      'scroll-padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px))',
    );
  });

  it('sizes the root app shell to 100% of the clamped body height rather than overflowing 100dvh', () => {
    const shellCss = appShellStyles.map((s) => s.toString()).join('\n');
    expect(shellCss).toContain('height: 100%;');
    expect(shellCss).toContain('min-height: 0;');
    expect(shellCss).not.toContain('height: 100dvh;');
  });

  it('switches mobile Show tabs, toggles chart vs ring-log panels, and displays active ring alert banner', async () => {
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    const frame = {
      ...createSkeletonLiveFrame(slot),
      feedbackTracks: [
        {
          id: 'ring-2k',
          slotId: slot.id,
          slotName: slot.name,
          slotColor: slot.color,
          frequencyHz: 2480,
          isoBandHz: 2500,
          isoBandLabel: '2.5 kHz',
          musicalNote: 'D#7',
          peakLevelDb: -8,
          prominenceDb: 18,
          estimatedQ: 24,
          durationMs: 600,
          firstDetectedAt: '12:00:00',
          latchRemainingRatio: 1,
          state: 'feedback' as const,
        },
      ],
    };
    sources.setLiveFrames([frame]);

    const deck = new WsmMobileShowDeck();
    deck.workspace = {
      workspaceMode: 'show',
      layoutPreset: 'show-dual',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      tuningAdvancedOpen: false,
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn(),
      subscribe: () => () => {},
    } as WorkspaceLayoutTarget;
    deck.audio = {
      engine: {
        getLiveSlots: () => [slot],
        getLiveSlot: () => slot,
      } as unknown as AudioEngine,
      availableChannels: 2,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      wakeLockActive: true,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      resetShowLog: vi.fn(),
      exportSplCsv: vi.fn(),
      setSplHistoryWindow: vi.fn(),
      persistState: vi.fn(),
      subscribe: () => () => {},
    } as unknown as AudioSessionTarget;
    deck.mixerWatch = {
      modalOpen: false,
      config: createDefaultMixerWatchSessionConfig(),
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 0,
      draftPresetName: '',
      openModal: vi.fn(),
      closeModal: vi.fn(),
      setDraftPresetName: vi.fn(),
      saveNewPreset: vi.fn(),
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch: vi.fn(),
      subscribe: () => () => {},
    } as MixerWatchTarget;
    deck.sources = sources;

    document.body.appendChild(deck);
    await deck.updateComplete;

    expect(deck.shadowRoot!.querySelector('wsm-chart-column')).not.toBeNull();
    expect(
      deck.shadowRoot!.querySelector('[data-testid="mobile-ring-alert-banner"]'),
    ).not.toBeNull();

    // Switch to Rings tab -> unmounts chart column and mounts ring log card
    (
      deck.shadowRoot!.querySelector('[data-testid="mobile-tab-rings"]') as HTMLButtonElement
    ).click();
    await deck.updateComplete;
    expect(deck.shadowRoot!.querySelector('wsm-chart-column')).toBeNull();
    expect(deck.shadowRoot!.querySelector('wsm-ring-log-card')).not.toBeNull();

    // Switch to Mics & Cal tab -> mounts wsm-live-mics-card and wsm-show-limits-card
    (
      deck.shadowRoot!.querySelector('[data-testid="mobile-tab-mics"]') as HTMLButtonElement
    ).click();
    await deck.updateComplete;
    expect(deck.shadowRoot!.querySelector('wsm-live-mics-card')).not.toBeNull();
    expect(deck.shadowRoot!.querySelector('wsm-show-limits-card')).not.toBeNull();
  });

  it('hides eqBands on wsm-chart-column when the active Virtual EQ is muted', async () => {
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    sources.setLiveFrames([createSkeletonLiveFrame(slot)]);
    const eq = sources.addVirtualEqSource();

    const deck = new WsmMobileShowDeck();
    deck.workspace = {
      workspaceMode: 'show',
      layoutPreset: 'show-dual',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      tuningAdvancedOpen: false,
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn(),
      subscribe: () => () => {},
    } as WorkspaceLayoutTarget;
    deck.audio = {
      engine: {
        getLiveSlots: () => [slot],
        getLiveSlot: () => slot,
      } as unknown as AudioEngine,
      availableChannels: 2,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      wakeLockActive: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      resetShowLog: vi.fn(),
      exportSplCsv: vi.fn(),
      setSplHistoryWindow: vi.fn(),
      persistState: vi.fn(),
      subscribe: () => () => {},
    } as unknown as AudioSessionTarget;
    deck.mixerWatch = {
      modalOpen: false,
      config: createDefaultMixerWatchSessionConfig(),
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 0,
      draftPresetName: '',
      openModal: vi.fn(),
      closeModal: vi.fn(),
      setDraftPresetName: vi.fn(),
      saveNewPreset: vi.fn(),
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch: vi.fn(),
      subscribe: () => () => {},
    } as MixerWatchTarget;
    deck.sources = sources;

    document.body.appendChild(deck);
    await deck.updateComplete;

    const chartCol = deck.shadowRoot!.querySelector('wsm-chart-column') as WsmChartColumn;
    expect(chartCol.eqBands).toEqual(sources.getActiveEq()!.bands);

    sources.updateEqDsp(eq.id, { muted: true });
    await deck.updateComplete;
    expect(chartCol.eqBands).toBeNull();
  });
});
