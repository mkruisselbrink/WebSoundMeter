// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EqualizerSourceConfig } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import {
  createEmptyFrequencyDomainData,
  createEmptyTimeDomainData,
} from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import type { SourcePersistenceAdapter } from './source-store.js';
import { SourceStore } from './source-store.js';

function createMockLiveFrame(
  id: string = 'live-measurement',
  name: string = 'Live Measurement',
  magValue: number = 1.0,
  sampleRate = 48000,
): SourceData {
  const freqData = createEmptyFrequencyDomainData(65, sampleRate);
  freqData.magnitude.fill(magValue);
  freqData.phaseReal.fill(1.0);
  freqData.phaseImag.fill(0.0);
  const timeData = createEmptyTimeDomainData(128, sampleRate);
  timeData.impulse[64] = magValue;
  return {
    id,
    name,
    kind: 'measurement',
    color: '#38bdf8',
    visible: true,
    active: true,
    sampleRate,
    gainOffsetDb: 0,
    delayOffsetMs: 0,
    invertPolarity: false,
    createdAt: new Date().toISOString(),
    notes: '',
    freqData,
    timeData,
  };
}

function createMemoryPersistence(): {
  adapter: SourcePersistenceAdapter;
  saved: Map<string, SourceData>;
  savedEq: Map<string, EqualizerSourceConfig>;
  savedUnion: Map<string, UnionSourceConfig>;
} {
  const saved = new Map<string, SourceData>();
  const savedEq = new Map<string, EqualizerSourceConfig>();
  const savedUnion = new Map<string, UnionSourceConfig>();
  return {
    saved,
    savedEq,
    savedUnion,
    adapter: {
      loadAll: async () => Array.from(saved.values()),
      save: (src) => {
        saved.set(src.id, src);
      },
      remove: (id) => {
        saved.delete(id);
      },
      loadAllEq: async () => Array.from(savedEq.values()),
      saveEq: (eq) => {
        savedEq.set(eq.id, eq);
      },
      removeEq: (id) => {
        savedEq.delete(id);
      },
      loadAllUnion: async () => Array.from(savedUnion.values()),
      saveUnion: (u) => {
        savedUnion.set(u.id, u);
      },
      removeUnion: (id) => {
        savedUnion.delete(id);
      },
    },
  };
}

describe('SourceStore', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it('preserves per-slot live measurement visibility across incoming DSP frames and supports multiple simultaneous live sources', () => {
    const { adapter } = createMemoryPersistence();
    const store = new SourceStore(adapter);

    const f1 = createMockLiveFrame('live-measurement', 'FOH Center', 1.0);
    const f2 = createMockLiveFrame('live-2', 'FOH Outfill', 0.5);
    store.live.setFrames([f1, f2]);
    expect(store.live.getAll()).toHaveLength(2);
    expect(store.live.get('live-measurement')?.visible).toBe(true);
    expect(store.live.get('live-2')?.visible).toBe(true);

    // Hide second live measurement
    store.toggleVisibility('live-2', false);
    expect(store.live.get('live-2')?.visible).toBe(false);

    // Subsequent incoming frames must preserve visibility per live slot
    store.live.setFrames([f1, f2]);
    expect(store.live.get('live-measurement')?.visible).toBe(true);
    expect(store.live.get('live-2')?.visible).toBe(false);

    // Selecting 'live-2' makes it the active live source
    store.selection.select('live-2');
    expect(store.selection.activeLiveId).toBe('live-2');

    // Adding a Math Union automatically defaults to averaging the active live sources
    const union = store.authored.addUnion();
    expect(union.sourceIds).toEqual(['live-measurement', 'live-2']);
    const evaluatedUnion = store.getAllSources().find((s) => s.id === union.id);
    expect(evaluatedUnion).toBeDefined();
    expect(evaluatedUnion!.freqData.magnitude[10]).toBeCloseTo(0.75, 4);

    // Removing 'live-2' cleans it up and falls back active live source to 'live-measurement'
    store.selection.select('live-2');
    store.removeLiveSource('live-2');
    expect(store.live.getAll()).toHaveLength(1);
    expect(store.selection.selectedId).toBe('live-measurement');
  });

  it('captures, updates, and deletes stored traces while syncing persistence', () => {
    const { adapter, saved } = createMemoryPersistence();
    const store = new SourceStore(adapter);
    const listener = vi.fn();
    store.subscribe(listener);

    store.live.setFrame(createMockLiveFrame());
    const captured = store.captureCurrentTrace();
    expect(captured).not.toBeNull();
    expect(captured!.name).toBe('Live Measurement #1');
    expect(store.authored.stored.length).toBe(1);
    expect(saved.has(captured!.id)).toBe(true);

    // Capturing again while a stored trace is selected captures the live source, not the stored trace
    const captured2 = store.captureCurrentTrace();
    expect(captured2).not.toBeNull();
    expect(captured2!.name).toBe('Live Measurement #2');
    expect(store.authored.stored.length).toBe(2);
    store.authored.deleteStored(captured2!.id);

    store.authored.updateStored(captured!.id, { name: 'Main PA Left', gainOffsetDb: -2.5 });
    expect(store.authored.stored[0].name).toBe('Main PA Left');
    expect(saved.get(captured!.id)?.name).toBe('Main PA Left');
    expect(saved.get(captured!.id)?.gainOffsetDb).toBe(-2.5);

    store.authored.deleteStored(captured!.id);
    expect(store.authored.stored.length).toBe(0);
    expect(saved.has(captured!.id)).toBe(false);
    expect(store.selection.selectedId).toBe('live-measurement');
    expect(listener).toHaveBeenCalled();
  });

  it('memoizes Virtual EQ and Union source evaluations and persists them across reloads', async () => {
    const { adapter, savedEq, savedUnion } = createMemoryPersistence();
    const store = new SourceStore(adapter);
    store.live.setFrame(createMockLiveFrame());

    const eq = store.authored.addEq();
    const union = store.authored.addUnion();
    expect(savedEq.has(eq.id)).toBe(true);
    expect(savedUnion.has(union.id)).toBe(true);

    const firstEval = store.getAllSources();
    const secondEval = store.getAllSources();
    expect(firstEval).toBe(secondEval);

    const eqData1 = firstEval.find((s) => s.id === eq.id);
    const unionData1 = firstEval.find((s) => s.id === union.id);
    expect(eqData1).toBeDefined();
    expect(unionData1).toBeDefined();

    // Dragging an EQ band invalidates EQ evaluation and updates persisted EQ
    store.selection.select(eq.id);
    store.authored.dragActiveEqBand(1, 250, -4.5);
    const thirdEval = store.getAllSources();
    const eqData2 = thirdEval.find((s) => s.id === eq.id);
    expect(eqData2).not.toBe(eqData1);
    expect(store.authored.eq[0].bands[1].frequency).toBe(250);
    expect(savedEq.get(eq.id)?.bands[1].gainDb).toBe(-4.5);

    // Hydrate a second store from the same persistence adapter
    const reloadedStore = new SourceStore(adapter);
    reloadedStore.selection.select('non-existent-id');
    await reloadedStore.loadFromPersistence();
    expect(reloadedStore.authored.eq).toHaveLength(1);
    expect(reloadedStore.authored.union).toHaveLength(1);
    // Orphaned selectedSourceId is reset to live-measurement
    expect(reloadedStore.selection.selectedId).toBe('live-measurement');
  });

  it('deduplicates feedback ring log entries and inserts/deepens surgical Notch EQ cuts', () => {
    const { adapter } = createMemoryPersistence();
    const store = new SourceStore(adapter);
    const frameWithFeedback = createMockLiveFrame('live-measurement', 'FOH Center', 1.0);
    frameWithFeedback.feedbackTracks = [
      {
        id: 'live-measurement:2500',
        slotId: 'live-measurement',
        slotName: 'FOH Center',
        slotColor: '#38bdf8',
        state: 'feedback',
        frequencyHz: 2480,
        isoBandHz: 2500,
        isoBandLabel: '2.5 kHz',
        musicalNote: 'D#7 (-23c)',
        prominenceDb: 16.5,
        peakLevelDb: -5.0,
        estimatedQ: 40,
        durationMs: 400,
        firstDetectedAt: new Date().toISOString(),
        latchRemainingRatio: 1.0,
      },
    ];

    store.live.setFrames([frameWithFeedback]);
    expect(store.live.getFeedbackRingLog()).toHaveLength(1);
    expect(store.live.getFeedbackRingLog()[0].isoBandHz).toBe(2500);

    // First click on Notch EQ creates a Virtual EQ targeting 'live-measurement' with a severity-scaled cut
    const eqId = store.authored.applyFeedbackNotch(store.live.getFeedbackRingLog()[0]);
    const eq1 = store.authored.eq.find((e) => e.id === eqId)!;
    expect(eq1.targetSourceId).toBe('live-measurement');
    expect(eq1.bands[0].frequency).toBe(2480);
    expect(eq1.bands[0].q).toBe(24);
    expect(eq1.bands[0].gainDb).toBe(-12.0);

    // Second click on Notch EQ for the same frequency deepens the existing band by -3 dB -> -15 dB
    store.authored.applyFeedbackNotch(store.live.getFeedbackRingLog()[0]);
    const eq2 = store.authored.eq.find((e) => e.id === eqId)!;
    expect(eq2.bands[0].gainDb).toBe(-15.0);

    store.live.clearFeedbackRingLog();
    expect(store.live.getFeedbackRingLog()).toHaveLength(0);
  });

  it('merges culprit-attributed mixer rings with FOH slot rings and creates isolated per-culprit Notch EQs', () => {
    const { adapter } = createMemoryPersistence();
    const store = new SourceStore(adapter);
    const fohFrame = createMockLiveFrame('live-measurement', 'FOH Mic', 1.0);
    fohFrame.feedbackTracks = [
      {
        id: 'live-measurement-fb-1',
        slotId: 'live-measurement',
        slotName: 'FOH Mic',
        slotColor: '#38bdf8',
        state: 'ringing',
        frequencyHz: 2480,
        isoBandHz: 2500,
        isoBandLabel: '2.5 kHz',
        musicalNote: 'D#7 (-23c)',
        prominenceDb: 13.0,
        peakLevelDb: 80.0,
        estimatedQ: 18,
        durationMs: 200,
        firstDetectedAt: '20:00:00',
        latchRemainingRatio: 1.0,
        loopLocation: 'in-mix',
      },
    ];
    store.live.setFrames([fohFrame]);
    expect(store.live.getFeedbackRingLog()).toHaveLength(1);

    // Next frame resolves Stage Vox 2 (Ch 2) as the culprit at 2481 Hz + a stage-only 630 Hz ring on Acoustic Gtr (Ch 3)
    const enrichedFoh = createMockLiveFrame('live-measurement', 'FOH Mic', 1.0);
    enrichedFoh.feedbackTracks = [
      {
        ...fohFrame.feedbackTracks[0],
        state: 'feedback',
        frequencyHz: 2481,
        prominenceDb: 18.0,
        culprit: {
          channelIndex: 1,
          channelName: 'Stage Vox 2',
          confidencePct: 86,
          runnerUpLabel: 'Acoustic Gtr (9%)',
        },
        notchTargetKey: 'mixer-ch-1',
        notchTargetLabel: 'Stage Vox 2 (Ch 2)',
      },
    ];
    const stageOnlyTracks = [
      {
        id: 'mixer-ch-2-fb-1',
        slotId: 'mixer-ch-2',
        slotName: 'Acoustic Gtr',
        slotColor: '#10b981',
        state: 'ringing' as const,
        frequencyHz: 630,
        isoBandHz: 630,
        isoBandLabel: '630 Hz',
        musicalNote: 'D#5 (+15c)',
        prominenceDb: 12.5,
        peakLevelDb: 78.0,
        estimatedQ: 16,
        durationMs: 160,
        firstDetectedAt: '20:00:01',
        latchRemainingRatio: 1.0,
        loopLocation: 'stage-only' as const,
        culprit: {
          channelIndex: 2,
          channelName: 'Acoustic Gtr',
          confidencePct: 81,
        },
        notchTargetKey: 'mixer-ch-2',
        notchTargetLabel: 'Acoustic Gtr (Ch 3)',
      },
    ];

    store.live.setFrames([enrichedFoh], stageOnlyTracks);
    // 2480/2481 Hz merged in-place (not duplicated!), plus 630 Hz stage-only track = 2 log items total
    expect(store.live.getFeedbackRingLog()).toHaveLength(2);
    const voxEntry = store.live.getFeedbackRingLog().find((t) => t.isoBandHz === 2500)!;
    const gtrEntry = store.live.getFeedbackRingLog().find((t) => t.isoBandHz === 630)!;
    expect(voxEntry.culprit?.channelName).toBe('Stage Vox 2');

    // Applying Notch EQ creates separate Virtual EQ cheat-sheets per culprit channel
    const voxEqId = store.authored.applyFeedbackNotch(voxEntry);
    const gtrEqId = store.authored.applyFeedbackNotch(gtrEntry);
    expect(voxEqId).not.toBe(gtrEqId);

    const voxEq = store.authored.eq.find((e) => e.id === voxEqId)!;
    const gtrEq = store.authored.eq.find((e) => e.id === gtrEqId)!;
    expect(voxEq.name).toBe('Notch — Stage Vox 2 (Ch 2)');
    expect(voxEq.culpritKey).toBe('mixer-ch-1');
    expect(voxEq.targetSourceId).toBe('live-measurement');
    expect(gtrEq.name).toBe('Notch — Acoustic Gtr (Ch 3)');
    expect(gtrEq.culpritKey).toBe('mixer-ch-2');
    expect(gtrEq.targetSourceId).toBe('live-measurement');
  });

  it('cancels pending 150ms debounced EQ drag autosave on undo so stale drag does not overwrite persistence', () => {
    vi.useFakeTimers();
    const { adapter, savedEq } = createMemoryPersistence();
    const store = new SourceStore(adapter);
    store.live.setFrame(createMockLiveFrame());

    const eq = store.authored.addEq();
    const originalFreq = eq.bands[1].frequency;
    const originalGainDb = eq.bands[1].gainDb;
    store.selection.select(eq.id);

    // Leading-edge drag persists immediately and arms the 150ms debounce window;
    // a follow-up drag within 150ms queues pendingDraggedEq for the trailing timer.
    store.authored.dragActiveEqBand(1, 250, -4.5);
    vi.advanceTimersByTime(50);
    store.authored.dragActiveEqBand(1, 340, -7.5);
    expect(store.authored.eq[0].bands[1].frequency).toBe(340);
    expect(store.authored.eq[0].bands[1].gainDb).toBe(-7.5);

    // Undo within the 150ms window reverts the EQ and persists the undone state;
    // advancing past 150ms must NOT allow the stale drag timer to overwrite saveEq.
    expect(store.authored.undo()).toBe(true);
    expect(store.authored.eq[0].bands[1].frequency).toBe(originalFreq);
    expect(store.authored.eq[0].bands[1].gainDb).toBe(originalGainDb);
    expect(savedEq.get(eq.id)?.bands[1].frequency).toBe(originalFreq);
    expect(savedEq.get(eq.id)?.bands[1].gainDb).toBe(originalGainDb);

    vi.advanceTimersByTime(200);
    expect(savedEq.get(eq.id)?.bands[1].frequency).toBe(originalFreq);
    expect(savedEq.get(eq.id)?.bands[1].gainDb).toBe(originalGainDb);
  });

  it('exposes focused StoredTraceStore, VirtualEqStore, and UnionSourceStore slices and emits typed change kinds', () => {
    const { adapter } = createMemoryPersistence();
    const store = new SourceStore(adapter);
    const kinds: string[] = [];
    store.subscribe((kind) => kinds.push(kind));

    store.live.setFrame(createMockLiveFrame());
    expect(kinds).toEqual(['live']);

    kinds.length = 0;
    const frd = '100 0.0 0.0\n1000 3.0 0.0\n10000 -2.0 0.0\n';
    const imported = store.authored.storedTraces.importFrd(frd, 'prediction.frd');
    expect(imported.name).toBe('prediction');
    expect(store.authored.storedTraces.all).toHaveLength(1);
    expect(store.selection.selectedId).toBe(imported.id);
    expect(kinds).toEqual(['authored']);

    store.authored.storedTraces.update(imported.id, { gainOffsetDb: 1.5 });
    expect(store.authored.storedTraces.all[0].gainOffsetDb).toBe(1.5);

    const eq = store.authored.virtualEqs.add();
    expect(store.authored.virtualEqs.all).toHaveLength(1);
    store.authored.virtualEqs.rename(eq.id, 'Main PA EQ');
    store.authored.virtualEqs.setTarget(eq.id, imported.id);
    store.authored.virtualEqs.updateDsp(eq.id, { muted: true });
    store.authored.virtualEqs.updateBand(eq.id, 0, { frequency: 120, gainDb: -3 });
    expect(store.authored.virtualEqs.all[0].name).toBe('Main PA EQ');
    expect(store.authored.virtualEqs.all[0].targetSourceId).toBe(imported.id);
    expect(store.authored.virtualEqs.all[0].bands[0].frequency).toBe(120);

    const union = store.authored.unions.add();
    expect(store.authored.unions.all).toHaveLength(1);
    store.authored.unions.update(union.id, { name: 'Diff Check', operation: 'diff-db' });
    expect(store.authored.unions.all[0].operation).toBe('diff-db');

    kinds.length = 0;
    store.selection.select('live-measurement');
    expect(kinds).toEqual(['selection']);

    // Deleting slices falls back selection cleanly
    store.selection.select(union.id);
    store.authored.unions.delete(union.id);
    expect(store.authored.unions.all).toHaveLength(0);
    expect(store.selection.selectedId).toBe('live-measurement');

    store.selection.select(eq.id);
    store.authored.virtualEqs.delete(eq.id);
    expect(store.authored.virtualEqs.all).toHaveLength(0);

    store.selection.select(imported.id);
    store.authored.storedTraces.delete(imported.id);
    expect(store.authored.storedTraces.all).toHaveLength(0);
    expect(store.selection.selectedId).toBe('live-measurement');
  });
});
