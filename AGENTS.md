# AGENTS.md — `WebSoundMeter`

Operational rules and architectural invariants for coding agents modifying the standalone `WebSoundMeter` repository. Shared DSP, acoustics, charting, state, PWA, UI, ESLint, and doc-tools primitives live in the `stagebus` dependency (`github:mkruisselbrink/stagebus`).

## Commands

- **Dev server (with `COOP`/`COEP` headers on port `5173`):** `npm run dev`
- **Dev server linked against a local `stagebus` checkout (instant HMR):** `LOCAL_STAGEBUS=../stagebus npm run dev`
- **Typecheck:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Format / Check:** `npm run format` / `npm run format:check`
- **Unit & integration tests:** `npm test` (watch: `npm run test:watch`)
- **Production build:** `npm run build`
- **Playwright E2E tests (port `5173`):** `npm run test:e2e`
- **Regenerate Retina documentation screenshots:** `npm run docs:screenshots`
- **Run full Critical User Journey (CUJ) suite & capture Retina screenshots:** `npm run build && npm run docs:cujs`
- **Re-render CUJ Markdown guides without Playwright:** `npm run docs:cujs:render`

## Real-Time 3-Thread Architecture

1. **Audio Thread (`src/threads/capture.worklet.ts`):**
   - Runs in `AudioWorkletGlobalScope` on 128-sample quanta (~2.67 ms at 48 kHz).
   - **Zero heap allocations** inside `process()`. Writes up to 8 physical hardware tap channels + 1 internal generator loopback channel (`slot 8`) into `MultiChannelRingBuffer` (`SharedArrayBuffer`), falling back to batched 1024-sample `MessagePort` chunks when cross-origin isolation is unavailable.
2. **DSP Worker Thread (`src/threads/dsp.worker.ts`, `src/dsp/dsp-worker-runtime.ts`, `src/dsp/dsp-worker-message-router.ts`):**
   - Pure TypeScript + `stagebus/dsp` + `stagebus/acoustics` (zero DOM / Lit imports). `dsp.worker.ts` is an entry-only Web Worker host (`zero exports`) delegating all message handling, ring-buffer/simulator consumption, and 32-ch `MixerInputWatchScanner` sweeps to the directly unit-testable `DspWorkerRuntime` class.
   - Drives `MeasurementPipeline` instances across simultaneous live measurement slots (`SHARED_MEASUREMENT_CONFIG_KEYS` in `src/domain/measurement/measurement-config.ts` synchronize FFT size, window, averaging, and octave smoothing across slots so `Math Union` traces always share identical frequency bins).
   - Stateful time-domain `BroadbandMeterBank` (`src/dsp/weighting-meters.ts`) uses explicit runtime `sampleRateHz` (`createWeightingBiquadCoeffs` from `stagebus/acoustics`) and preserves `consumeEpochEnergy()` for SPL/Leq logging.
3. **UI & Rendering Thread (`src/app/`, `src/features/`, `src/shared-ui/`, `src/charts/`, `src/domain/`, `src/state/`, `src/persistence/`):**
   - `AudioSessionController` (`src/app/controllers/audio-session-controller.ts`, composing `HardwareRecoveryController`, `HardwareRoutingController`, `SlotSessionController`, `CalibrationSessionController`, `GeneratorSessionController`, `SplSessionController`, and `MixerWatchAudioController`), `MixerWatchController` (`src/app/controllers/mixer-watch-controller.ts`), and `WorkspaceLayoutController` (`src/app/controllers/workspace-layout-controller.ts`) own audio lifecycle, dual-device Mixer Input Watch (`DualDeviceCaptureCoordinator`), Tuning vs. Show mode layouts, routing, SPL alerts, and URL / `localStorage` autosave, feeding `<wsm-topbar>`, `<wsm-tuning-sidebar>`, lazy-loaded (`LazyElementController` from `stagebus/ui/lazy-load`) `<wsm-show-sidebar>`, `<wsm-mobile-show-deck>`, and `<wsm-mixer-watch-modal>`.
   - `SourceStore` (`src/state/source-store.ts`) composes `AuthoredSourceStore` (`StoredTraceStore`, `VirtualEqStore`, `UnionSourceStore` backed by `stagebus/state`'s `ReactiveUndoStore`) **strictly around user-authored state** (`storedSources`, `eqSources`, `unionSources`, and live slot user metadata) while delegating 25 FPS telemetry to `LiveTelemetryFeed` (`src/state/live-telemetry-feed.ts`) and virtual EQ/Union evaluation to `DerivedSourceEvaluator` (`src/domain/sources/derived-source-evaluator.ts`), emitting `'live' | 'authored' | 'selection'` change kinds. **Never** store 25 FPS telemetry (`liveSourcesById`, `feedbackRingLog`, or `Float32Array` bins) inside undo snapshots.

## Browser Persistence Invariants (Do Not Rename)

Renaming any of these constants will wipe existing user calibrations, stored traces, or compliance logs:

- **`localStorage` Workspace Key:** `'web-sound-meter:workspace:v1'` (`src/persistence/workspace-session.ts`)
- **`IndexedDB` Database:** `DB_NAME = 'web-sound-meter-db'`, `DB_VERSION = 3` (`src/persistence/session-storage.ts`, `fallbackMode: 'noop'`)
  - `'stored-traces'` — Captured & imported `.frd` traces
  - `'eq-sources'` — Virtual DSP / Parametric EQ configurations (`EqualizerSourceConfig`)
  - `'union-sources'` — Multi-trace Math / Union configurations (`UnionSourceConfig`)
  - `'calibration-curves'` — Microphone calibration files (`.cal` / `.frd` / `.txt`)
  - `'spl-show-logs'` — Rolling SPL / Leq compliance checkpoints
- **Service Worker Cache Prefix:** `'wsm-precache-'`, version `'v3'` (`vite.config.ts`)

## UI, DSP & Testing Guardrails

- **Tuning Mode vs. Show Mode Sidebars:** **🛠 Tuning** mode uses `stagebus/define/sbus-entity-tree` (`<sbus-entity-tree>`) inside `<wsm-tuning-sidebar>` (`src/features/tuning/wsm-tuning-sidebar.ts`), while **🎚 Show** mode uses `<wsm-show-sidebar>` (`src/features/show/wsm-show-sidebar.ts`) / `<wsm-mobile-show-deck>` (`src/features/show/wsm-mobile-show-deck.ts`). Keep both workflows intact.
- **Module Size & Component Splitting (`<= 500` LOC):** Keep modules focused (`max-lines: 500` enforced as ESLint `error`), extract Shadow DOM CSS into `*.css.ts` with zero raw `style="..."` attributes, and respect the composable feature/layer import boundaries enforced in `eslint.config.js`. When a UI component grows complex, split by extracting a child custom element (owning its own state) or a Lit `ReactiveController`—never a render function with a `>10`-field props bag.
- **Virtual EQ (`src/domain/sources/eq-source.ts`):** Evaluates the full `stagebus/dsp` `SourceDspConfig` chain (Gain, Electronic Delay $e^{-j\omega\tau}$, Polarity, Mute, Butterworth / Linkwitz-Riley HPF & LPF crossovers, and Parametric EQ bands at `DSP_REFERENCE_SAMPLE_RATE_HZ = 192000`) and renders its editor via lazy-loaded `<wsm-eq-inspector>` (`src/features/tuning/inspectors/eq/wsm-eq-inspector.ts`) wrapping `stagebus/define/sbus-dsp-chain-editor`. On-chart EQ handle dragging, Auto-Flatten Room Modes (`auto-eq-matcher.ts`), and Feedback Watch notch insertion index strictly into `eqBands[]` independent of active crossover sections.
- **Chart Rendering (`src/charts/wsm-chart-panel.ts`, `src/charts/wsm-chart-column.ts`, `src/charts/wsm-chart-header.ts`, `src/charts/chart-scene-adapter.ts`):** `<wsm-chart-panel>` subclasses `stagebus/charts`'s `SbusChartPanelBase`, mapping `SourceData[]` directly to `ChartScene` TypedArrays (`Float32Array`) with `WeakMap` RTA bar caching (`1/3`, `1/6`, `1/12` octave) so 25 FPS frames allocate zero per-bin objects.
- **Test Layout & Selectors:** Co-locate unit tests alongside source files (`src/**/*.test.ts`, with DOM/Lit suites matched by `domIncludes` in `vitest.config.ts` using `stagebus/vitest`'s `happy-dom` project). Keep `tests/integration/` and the split Playwright suites (`tests/e2e/demo-simulator.spec.ts`, `live-show-responsive.spec.ts`, `hardware-pwa-recovery.spec.ts`, `mixer-watch-feedback.spec.ts`) intact, and preserve all `data-testid` attributes.
- **Critical User Journeys (CUJs) & Visual Verification:** Every user-facing feature, layout, modal, or workflow change must update and verify the matching domain CUJ runner (`docs/scripts/cuj-*.ts`) and its co-located `CUJ_SUITE_DOC`:
  - Always name CUJ files and slugs by **functional domain** (e.g., `cuj-audio-io.ts`, `cuj-pa-tuning.ts`, `cuj-eq-and-frd.ts`, `cuj-live-show.ts`) — **never** use milestone or phase labels in code or filenames.
  - Run `npm run build && npm run docs:cujs` to verify all Playwright assertions and regenerate local Retina screenshots in `docs/cujs/images/` (gitignored) alongside tracked `docs/cujs/*.md` guides (or `npm run docs:cujs:render` after prose-only edits).
  - Run the shared **CUJ Visual, Ergonomics & Workflow Review Protocol** at `node_modules/stagebus/skills/cuj-visual-review/SKILL.md` (or `../stagebus/skills/cuj-visual-review/SKILL.md` in the SoundTools workspace): launch a fresh-context review loop over every new or changed PNG in `docs/cujs/images/` that evaluates both **pixel-level visual craft** (clipping, overlap, contrast, alignment, chart rendering) AND **higher-level user ergonomics / workflow coherence**, fixing blocking issues and explicitly surfacing any remaining `MINOR` findings to the user rather than silently dismissing them.
  - `tests/docs-integrity.test.ts` enforces zero drift between `docs/scripts/cuj-*.ts` and `docs/cujs/*.md` (`verifyCujDocsInSync`) and zero missing/orphaned PNGs when `docs/cujs/images/` exists (`validateDocImagesAcrossFiles`).
- **SPDX Header:** Start every `.ts` / `.js` file with:
  ```ts
  // Copyright (C) 2026 WebSoundMeter Contributors
  // SPDX-License-Identifier: MIT
  ```

## Audio, DSP & Live Show Mode Invariants

- **Hardware Reload Gesture Deferral & Native Clock Rate:**
  - When reloading in `'hardware'` input mode, start paused (`isPaused = true`, `hardwareStreamDeferred = true`) and display the remembered `selectedDeviceLabel` until the user clicks **Resume** (which supplies the browser user gesture for `AudioContext.resume()` / `getUserMedia`).
  - Instantiate `new AudioContext()` without forcing `{ sampleRate: 48000 }`, forward the actual `audioContext.sampleRate` to `dsp.worker.ts`, clear `MultiChannelRingBuffer` (which uses unsigned 32-bit `Uint32Array` atomic indices + `>>> 0` wrap-around so counters never overflow after 12.4 hours at 48 kHz) on mode switch, and guard `setInputMode()` with a concurrency sequence token (`modeSwitchSeq`).
  - Always resolve `slot.referenceChannel` (`REFERENCE_CHANNEL_GLOBAL = -2` for Follow Global Ref, `-1` for Internal Generator Loopback on ring-buffer slot `8`, or `0..63` for physical input channels) via `resolveEffectiveReferenceChannel()` in both `live-slot-manager.ts` and `dsp.worker.ts`.
- **DSP Pipeline Correctness & Drift Prevention:**
  - **Never Double-Weight `BroadbandMeterBank`:** Pass gain-adjusted, unweighted `rawM` into `BroadbandMeterBank.processSample()`—never `filtM` (output of `preFilterM`), as `BroadbandMeterBank` already runs parallel Z, A, and C biquad cascades internally.
  - **Periodic Running-Sum Recalibration & Wall-Clock `dtSeconds`:** Keep the 1,024-frame FIFO running-sum recomputation in `TransferFunctionAnalyzer` (and reallocate coherence FIFOs when `coherenceDepth` changes) plus the 1,024-second recomputation in `SplHistoryTracker` to prevent floating-point drift over multi-hour shows. Measure real `dtSeconds` via `performance.now()` (clamped to `[0.005, 0.25]`) in `dsp.worker.ts`, and never alias an unknown `slotId` onto Slot 0 in `getOrCreateSlotRuntime(slotId)`.
  - **Linear-Only Impulse Union:** In `union-source.ts`, combine `timeData.impulse` only for linear superposition operations (`sum`, `subtract`, `vector-avg`, `power-avg`); leave `timeData.impulse` zeroed for `apply`, `diff-db`, `min`, and `max`.
- **Live Show Mode Safety & Dual-Resolution SPL History:**
  - **Hardware Generator Safety Interlock:** Entering **🎚 Show** mode while `audioInputMode === 'hardware'` must force `genConfig.enabled = false` and hide generator controls (and never auto-enable on return to **🛠 Tuning**). In `'simulator'` mode, keep generator and per-slot Simulator Preset controls accessible inside Show mode.
  - **Mode-Scoped Layouts & Stored Trace Filtering:** `WorkspaceLayoutController` maintains independent layout presets/plots for Tuning (`pa-triple`, `tf-dual`, `rta-mix`, `single`) vs. Show (`show-dual`, `show-triple`, `single`). `getVisibleSourcesForMode()` hides `kind === 'stored'` traces in Show mode without mutating their persisted `visible` flags.
  - **Tier B → Tier A Checkpoint Backfill & Multi-Slot Plotting:** `SplHistoryTracker` runs Tier A (`4 Hz`, 5-min ring for `1m`/`5m` views) and Tier B (`1 Hz`, 4-hour ring for `15m`/`1h`/`4h` views, persisted to IndexedDB `'spl-show-logs'`). `hydrateCheckpoint()` must backfill the latest 300 s of Tier B into Tier A (and `dsp.worker.ts` must immediately post `splHistory` on `'hydrate-spl-history'` / `'set-spl-history-window'`) so `1m`/`5m` views work right after reload. `buildSplHistoryTraces()` must render all visible live slots in every `SplHistoryTraceMode` using each slot's `src.color` (differentiating metrics via solid/dashed/dotted line styles and opacity).
  - **4 Hz `epochSeq` Throttling:** `dsp.worker.ts` only attaches `splHistory` when `epochSeq` advances (or on window/hydration changes); `LiveTelemetryFeed.setLiveFrames()` must preserve `existing.splHistory` when an intermediate 40 ms frame omits it.
- **Virtual EQ Dual-Field Sync & Zero-Allocation Hot Loops:**
  - Keep `EqualizerSourceConfig.bands` (`BiquadSpec[]`) and `config.dsp.eqBands` (`ParametricEqBand[]`) synchronized via `normalizeEqSourceConfig`, `syncEqConfigWithBands`, or `applyPatchToEqConfig`.
  - Use `writeEffectiveBinResponse()` with pre-allocated scratch structs in `eq-source.ts` and `union-source.ts`, preserve `WeakMap` caches for EQ curves and RTA octave bars, and debounce IndexedDB writes (`150 ms`) during on-chart EQ handle drags.
