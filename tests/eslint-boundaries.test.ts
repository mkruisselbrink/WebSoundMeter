// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import path from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

const eslint = new ESLint({
  cwd: REPO_ROOT,
});

function withHeader(body: string): string {
  return [
    '// Copyright (C) 2026 WebSoundMeter Contributors',
    '// SPDX-License-Identifier: MIT',
    '',
    '/** Probe fixture for ESLint architectural boundary tests. */',
    '',
    body,
    '',
  ].join('\n');
}

async function lintProbe(relFilePath: string, body: string) {
  const results = await eslint.lintText(withHeader(body), {
    filePath: path.resolve(REPO_ROOT, relFilePath),
  });
  return results[0]?.messages ?? [];
}

describe('ESLint resolved-path boundaries, DOM globals, and filename probes', () => {
  it('blocks ?worker, ?worker&url, and ?raw imports of dsp.worker.ts and capture.worklet.ts outside bridge/router', async () => {
    const workerMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `import WorkerCtor from '../../threads/dsp.worker.ts?worker';\nexport const w = WorkerCtor;`,
    );
    expect(workerMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const workerRawMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `import workerSource from '../../threads/dsp.worker.ts?raw';\nexport const src = workerSource;`,
    );
    expect(workerRawMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const workletMsgs = await lintProbe(
      'src/app/probe.ts',
      `import workletUrl from '../threads/capture.worklet.ts?worker&url';\nexport const u = workletUrl;`,
    );
    expect(workletMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const workletRawMsgs = await lintProbe(
      'src/app/probe.ts',
      `import workletSource from '../threads/capture.worklet.ts?raw';\nexport const s = workletSource;`,
    );
    expect(workletRawMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const allowedWorklet = await lintProbe(
      'src/audio/hardware-audio-router.ts',
      `import CaptureWorkletUrl from '../threads/capture.worklet.ts?worker&url';\n/** Probe export. */\nexport const u = CaptureWorkletUrl;`,
    );
    expect(allowedWorklet.filter((m) => m.severity === 2)).toEqual([]);
  });

  it('blocks DOM globals (document, window, localStorage) in domain/, dsp/, and threads/', async () => {
    const domainMsgs = await lintProbe(
      'src/domain/sources/probe.ts',
      `export const title = document.title;`,
    );
    expect(domainMsgs.some((m) => m.ruleId === 'no-restricted-globals')).toBe(true);

    const dspMsgs = await lintProbe('src/dsp/probe.ts', `export const width = window.innerWidth;`);
    expect(dspMsgs.some((m) => m.ruleId === 'no-restricted-globals')).toBe(true);

    const threadMsgs = await lintProbe(
      'src/threads/probe.ts',
      `export const saved = localStorage.getItem('x');`,
    );
    expect(threadMsgs.some((m) => m.ruleId === 'no-restricted-globals')).toBe(true);
  });

  it('blocks cross-feature imports including depth-3 and unregistered new feature folders', async () => {
    const crossMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `import { WsmTuningSidebar } from '../tuning/wsm-tuning-sidebar.js';\nexport const ref = WsmTuningSidebar;`,
    );
    expect(crossMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const deepCrossMsgs = await lintProbe(
      'src/features/tuning/inspectors/eq/probe.ts',
      `import { WsmShowSidebar } from '../../../show/wsm-show-sidebar.js';\nexport const ref = WsmShowSidebar;`,
    );
    expect(deepCrossMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const newFeatureMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `import { widget } from '../probe-new/widget.js';\nexport const ref = widget;`,
    );
    expect(newFeatureMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('allows domain/mixer-watch imports from sibling features without false positives', async () => {
    const msgs = await lintProbe(
      'src/features/tuning/probe.ts',
      `import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';\n/** Probe export. */\nexport const cfg = createDefaultMixerWatchSessionConfig();`,
    );
    expect(msgs.filter((m) => m.severity === 2)).toEqual([]);
  });

  it('blocks dynamic import() outside approved lazy-loading entry points', async () => {
    const dynMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `export async function load(): Promise<unknown> {\n  return import('./wsm-show-sidebar.js');\n}`,
    );
    expect(dynMsgs.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);
  });

  it('blocks *-helpers.ts and *-sections.ts grab-bag filenames', async () => {
    const helpersMsgs = await lintProbe('src/state/probe-helpers.ts', `export const x = 1;`);
    expect(helpersMsgs.some((m) => m.ruleId === 'sbus/no-grab-bag-filenames')).toBe(true);

    const sectionsMsgs = await lintProbe(
      'src/features/show/probe-sections.ts',
      `export const x = 1;`,
    );
    expect(sectionsMsgs.some((m) => m.ruleId === 'sbus/no-grab-bag-filenames')).toBe(true);
  });

  it('blocks dsp -> audio, persistence -> audio, and stagebus barrel imports', async () => {
    const dspAudioMsgs = await lintProbe(
      'src/dsp/probe.ts',
      `import { AudioEngine } from '../audio/audio-engine.js';\nexport const E = AudioEngine;`,
    );
    expect(dspAudioMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const persistAudioMsgs = await lintProbe(
      'src/persistence/probe.ts',
      `import { AudioEngine } from '../audio/audio-engine.js';\nexport const E = AudioEngine;`,
    );
    expect(persistAudioMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const barrelMsgs = await lintProbe(
      'src/app/probe.ts',
      `import { SbusModal } from 'stagebus/ui';\nexport const M = SbusModal;`,
    );
    expect(barrelMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const uiAllMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `import 'stagebus/ui/all';\nexport const ok = true;`,
    );
    expect(uiAllMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const audioUiAllMsgs = await lintProbe(
      'src/app/probe.ts',
      `import 'stagebus/audio-ui/all';\nexport const ok = true;`,
    );
    expect(audioUiAllMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('blocks domain -> dsp and shared-ui/features -> state/audio/persistence imports', async () => {
    const domainDspMsgs = await lintProbe(
      'src/domain/sources/probe.ts',
      `import { DEFAULT_MEASUREMENT_CONFIG } from '../../dsp/measurement-config.js';\nexport const cfg = DEFAULT_MEASUREMENT_CONFIG;`,
    );
    expect(domainDspMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const sharedStateMsgs = await lintProbe(
      'src/shared-ui/probe.ts',
      `import { SourceStore } from '../state/source-store.js';\nexport const S = SourceStore;`,
    );
    expect(sharedStateMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const sharedAudioMsgs = await lintProbe(
      'src/shared-ui/probe.ts',
      `import { AudioEngine } from '../audio/audio-engine.js';\nexport const A = AudioEngine;`,
    );
    expect(sharedAudioMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const sharedPersistMsgs = await lintProbe(
      'src/shared-ui/probe.ts',
      `import { loadWorkspaceSession } from '../persistence/workspace-session.js';\nexport const l = loadWorkspaceSession;`,
    );
    expect(sharedPersistMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const featureStateMsgs = await lintProbe(
      'src/features/tuning/probe.ts',
      `import { SourceStore } from '../../state/source-store.js';\nexport const S = SourceStore;`,
    );
    expect(featureStateMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const featureAudioMsgs = await lintProbe(
      'src/features/show/probe.ts',
      `import { AudioEngine } from '../../audio/audio-engine.js';\nexport const A = AudioEngine;`,
    );
    expect(featureAudioMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);

    const featurePersistMsgs = await lintProbe(
      'src/features/mixer-watch/probe.ts',
      `import { loadWorkspaceSession } from '../../persistence/workspace-session.js';\nexport const l = loadWorkspaceSession;`,
    );
    expect(featurePersistMsgs.some((m) => m.ruleId === 'sbus/import-boundaries')).toBe(true);
  });

  it('blocks new URL(..., import.meta.url) outside audio-engine-worker-bridge.ts and enforces workerFiles DOM rules', async () => {
    const metaUrlDisallowed = await lintProbe(
      'src/features/show/probe.ts',
      `export const workerUrl = new URL('../../threads/dsp.worker.ts', import.meta.url);`,
    );
    expect(metaUrlDisallowed.some((m) => m.ruleId === 'sbus/no-meta-url-imports')).toBe(true);

    const metaUrlAllowed = await lintProbe(
      'src/audio/audio-engine-worker-bridge.ts',
      `/** Probe export. */\nexport const workerUrl = new URL('../threads/dsp.worker.ts', import.meta.url);`,
    );
    expect(metaUrlAllowed.filter((m) => m.severity === 2)).toEqual([]);

    // noDomGlobals forbids navigator/location in domain/ and dsp/, plus globalThis.document everywhere in zero-DOM & workerFiles
    const domainNavMsgs = await lintProbe(
      'src/domain/sources/probe.ts',
      `export const ua = navigator.userAgent;`,
    );
    expect(domainNavMsgs.some((m) => m.ruleId === 'no-restricted-globals')).toBe(true);

    const threadGlobalDocMsgs = await lintProbe(
      'src/threads/probe.ts',
      `export const doc = globalThis.document;`,
    );
    expect(threadGlobalDocMsgs.some((m) => m.ruleId === 'no-restricted-properties')).toBe(true);

    // workerFiles preserves Event / CustomEvent / navigator / location in src/threads/**
    const threadAllowedMsgs = await lintProbe(
      'src/threads/probe.ts',
      `/** Probe export. */\nexport function makeEvent(): Event {\n  return new CustomEvent('tick', { detail: navigator.hardwareConcurrency });\n}`,
    );
    expect(threadAllowedMsgs.filter((m) => m.severity === 2)).toEqual([]);
  });
});
