// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DerivedSourceEvaluator } from './derived-source-evaluator.js';
import {
  createDefaultEqBands,
  createDefaultEqDspConfig,
  type EqualizerSourceConfig,
} from './eq-source.js';
import {
  createEmptyFrequencyDomainData,
  createEmptyTimeDomainData,
  type SourceData,
} from './source-data.js';
import type { UnionSourceConfig } from './union-source.js';

function makeTrace(id: string, mag: number): SourceData {
  const freqData = createEmptyFrequencyDomainData(65, 48000);
  freqData.module.fill(mag);
  freqData.magnitude.fill(mag);
  freqData.phaseReal.fill(1);
  return {
    id,
    name: id,
    kind: 'stored',
    color: '#38bdf8',
    visible: true,
    active: true,
    gainOffsetDb: 0,
    delayOffsetMs: 0,
    invertPolarity: false,
    notes: '',
    createdAt: '',
    sampleRate: 48000,
    freqData,
    timeData: createEmptyTimeDomainData(128, 48000),
  };
}

describe('DerivedSourceEvaluator', () => {
  it('memoizes unchanged references and recomputes when EQ or Union configs change', () => {
    const evaluator = new DerivedSourceEvaluator();
    const live = [makeTrace('live-1', 1.0)];
    const stored = [makeTrace('stored-1', 2.0)];
    const bands = createDefaultEqBands();
    const eq: EqualizerSourceConfig = {
      id: 'eq-1',
      name: 'Main EQ',
      color: '#10b981',
      visible: true,
      bands,
      dsp: { ...createDefaultEqDspConfig(bands), gainDb: 6 },
      targetSourceId: 'live-1',
      createdAt: '',
    };
    const eqList = [eq];
    const union: UnionSourceConfig = {
      id: 'union-1',
      name: 'Sum',
      color: '#f59e0b',
      visible: true,
      operation: 'vector-avg',
      sourceIds: ['live-1', 'stored-1'],
      createdAt: '',
    };
    const unionList = [union];

    const first = evaluator.evaluateAll(live, stored, eqList, unionList);
    expect(first.map((s) => s.id)).toEqual(['live-1', 'stored-1', 'eq-1', 'union-1']);

    // Identical input array references return exact memoized array
    const second = evaluator.evaluateAll(live, stored, eqList, unionList);
    expect(second).toBe(first);

    // Updating EQ reference invalidates memoized EQ entry without affecting union entry
    const updatedEq = [{ ...eq, name: 'Main EQ Updated' }];
    const third = evaluator.evaluateAll(live, stored, updatedEq, unionList);
    expect(third).not.toBe(first);
    expect(third[2].name).toBe('Main EQ Updated');
    expect(third[3]).toBe(first[3]);

    evaluator.evictEq('eq-1');
    evaluator.evictUnion('union-1');
  });
});
