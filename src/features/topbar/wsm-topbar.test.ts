// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '../../audio/audio-engine.js';
import { DEFAULT_GENERATOR_CONFIG } from '../../dsp/signal-generator.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type {
  AudioSessionTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import { WsmTopbar } from './wsm-topbar.js';

function createTopbarTargets(overrides?: {
  workspaceMode?: 'tuning' | 'show';
  audioInputMode?: 'simulator' | 'hardware';
}) {
  const workspace: WorkspaceLayoutTarget = {
    workspaceMode: overrides?.workspaceMode ?? 'tuning',
    layoutPreset: 'pa-triple',
    audioInputMode: overrides?.audioInputMode ?? 'simulator',
    splWeighting: 'A',
    splTime: 'Fast',
    splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
    tuningAdvancedOpen: false,
    setSplWeighting: vi.fn(),
    setSplTime: vi.fn(),
    updateSplThresholds: vi.fn(),
    setTuningAdvancedOpen: vi.fn(),
    subscribe: () => () => {},
  };

  const audio: AudioSessionTarget = {
    engine: null as unknown as AudioEngine,
    calibrationMgr: {} as AudioSessionTarget['calibrationMgr'],
    audioDevices: [{ deviceId: 'mic-1', label: 'USB PreAmp' }],
    selectedDeviceId: 'mic-1',
    selectedDeviceLabel: 'USB PreAmp',
    availableChannels: 4,
    availableOutputChannels: 2,
    globalReferenceChannel: 1,
    generatorOutputChannel: -1,
    genConfig: { ...DEFAULT_GENERATOR_CONFIG },
    isPaused: false,
    isHardwareDisconnected: false,
    autoReleaseMinutes: 5,
    wakeLockActive: false,
    mixerChannelLevelsDbFs: {},
    persistState: vi.fn(),
    selectInputSource: vi.fn(async () => {}),
    setGlobalReferenceChannel: vi.fn(),
    setGeneratorOutputChannel: vi.fn(),
    updateGenerator: vi.fn(),
    togglePause: vi.fn(async () => {}),
    disconnectHardware: vi.fn(),
    setAutoReleaseMinutes: vi.fn(),
    addLiveSlot: vi.fn(),
    removeLiveSlot: vi.fn(),
    toggleSourceVisibility: vi.fn(),
    updateLiveSlotMeta: vi.fn(),
    updateMeasurementConfig: vi.fn(),
    findAndApplyDelay: vi.fn(),
    resetAveraging: vi.fn(),
    resetShowLog: vi.fn(),
    exportSplCsv: vi.fn(),
    setSplHistoryWindow: vi.fn(),
    selectCalibration: vi.fn(),
    deleteCalibration: vi.fn(),
    uploadCalibrationFile: vi.fn(),
    getEffectiveMixerDeviceIdentity: () => ({ deviceId: '', deviceLabel: '' }),
    subscribe: () => () => {},
  };

  const sources = new SourceStore({
    loadAll: async () => [],
    save: () => {},
    remove: () => {},
  });

  return { workspace, audio, sources };
}

describe('WsmTopbar', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('applies WCO safe-area custom properties, dispatches workspace mode/layout actions, and toggles pause & generator', async () => {
    const { workspace, audio, sources } = createTopbarTargets();
    const onWorkspaceModeChange = vi.fn();
    const onLayoutPresetChange = vi.fn();
    const onOpenHelp = vi.fn();

    const topbar = new WsmTopbar();
    topbar.audio = audio;
    topbar.workspace = workspace;
    topbar.sources = sources;
    topbar.wcoVisible = true;
    topbar.wcoInsets = { left: 16, right: 120, top: 0, height: 38 };
    topbar.onWorkspaceModeChange = onWorkspaceModeChange;
    topbar.onLayoutPresetChange = onLayoutPresetChange;
    topbar.onOpenHelp = onOpenHelp;

    document.body.appendChild(topbar);
    await topbar.updateComplete;

    expect(topbar.style.getPropertyValue('--sbus-wco-left')).toBe('16px');
    expect(topbar.style.getPropertyValue('--sbus-wco-right')).toBe('120px');

    (
      topbar.shadowRoot!.querySelector('[data-testid="btn-mode-show"]') as HTMLButtonElement
    ).click();
    expect(onWorkspaceModeChange).toHaveBeenCalledWith('show');

    (
      topbar.shadowRoot!.querySelector('[data-testid="btn-layout-2x"]') as HTMLButtonElement
    ).click();
    expect(onLayoutPresetChange).toHaveBeenCalledWith('tf-dual');

    (topbar.shadowRoot!.querySelector('[data-testid="btn-help"]') as HTMLButtonElement).click();
    expect(onOpenHelp).toHaveBeenCalledTimes(1);

    const routing = topbar.shadowRoot!.querySelector('wsm-input-routing')!;
    await (routing as { updateComplete: Promise<boolean> }).updateComplete;
    (routing.shadowRoot!.querySelector('[data-testid="btn-pause"]') as HTMLButtonElement).click();
    expect(audio.togglePause).toHaveBeenCalledTimes(1);

    const gen = topbar.shadowRoot!.querySelector('wsm-generator')!;
    await (gen as { updateComplete: Promise<boolean> }).updateComplete;
    (
      gen.shadowRoot!.querySelector('[data-testid="btn-generator-toggle"]') as HTMLButtonElement
    ).click();
    expect(audio.updateGenerator).toHaveBeenCalledWith({ enabled: false });
  });

  it('locks out wsm-generator when in Show + Hardware mode and hides SPL/Layout on mobile Show', async () => {
    const { workspace, audio, sources } = createTopbarTargets({
      workspaceMode: 'show',
      audioInputMode: 'hardware',
    });

    const topbar = new WsmTopbar();
    topbar.audio = audio;
    topbar.workspace = workspace;
    topbar.sources = sources;
    topbar.isMobileShow = true;

    document.body.appendChild(topbar);
    await topbar.updateComplete;

    expect(topbar.shadowRoot!.querySelector('wsm-generator')).toBeNull();
    expect(topbar.shadowRoot!.querySelector('wsm-spl-meter')).toBeNull();
    expect(topbar.shadowRoot!.querySelector('[data-testid="btn-layout-2x"]')).toBeNull();
  });
});
