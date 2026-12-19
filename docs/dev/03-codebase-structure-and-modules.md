# 03. Codebase Structure & Module Reference

## 1. Technology Stack

| Layer                    | Technology                                                           | Role                                                                                                                                                                                                                           |
| :----------------------- | :------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Build & Dev Server**   | **Vite** + `stagebus/pwa/vite` + TypeScript (`strict: true`)         | Native `AudioWorklet` & `Web Worker` bundling, fast HMR, `COOP`/`COEP` headers for `SharedArrayBuffer`, and hashed `sw.js` build precaching.                                                                                   |
| **UI Components**        | **Lit 3** + `stagebus/ui/*` + `stagebus/define/*`                    | `<web-sound-meter-app>`, shared console CSS tokens, lazy-loaded `<sbus-modal>`, `<sbus-help-modal>`, `<sbus-entity-tree>`, `<sbus-dsp-chain-editor>`, and domain custom elements (`<wsm-topbar>`, `<wsm-show-sidebar>`, etc.). |
| **Audio I/O & Worklets** | **Web Audio API + `AudioWorklet`**                                   | Raw multi-channel `getUserMedia` routing (`HardwareAudioRouter`), worklet signal generator & dual-channel tap (`CaptureTapProcessor`), and lock-free `SPSC` `MultiChannelRingBuffer`.                                          |
| **DSP Engine**           | **Dedicated Web Worker + `stagebus/dsp` & `stagebus/acoustics`**     | Runs off the main UI thread and off the 2.67 ms audio thread (`src/threads/dsp.worker.ts`) over contiguous `Float32Array` buffers.                                                                                             |
| **Chart Rendering**      | **`stagebus/charts` (`<sbus-chart-panel>` / `<wsm-chart-panel>`)**   | WebGL2 + HiDPI Canvas2D acoustic plotter driven by zero-GC `Float32Array` `ChartScene` adapters (`chart-scene-adapter.ts`), `WeakMap` RTA bar caching, floating canvas cursor HUD, and on-chart EQ handles.                    |
| **Persistence & Undo**   | **`stagebus/state`**                                                 | 3-tier persistence (`url-state.ts`, `workspace-session.ts`, `session-storage.ts`) + `ReactiveUndoStore` (`Cmd/Ctrl + Z`) around authored user state. See [`stagebus`](https://github.com/mkruisselbrink/stagebus).             |
| **Automated Testing**    | **Vitest (`stagebus/vitest` `happy-dom` + `node`)** + **Playwright** | Co-located unit & component tests (`src/**/*.test.ts`), multi-module `tests/integration/*.test.ts`, and split Playwright E2E specs (`tests/e2e/*.spec.ts` on port `5173`).                                                     |

---

## 2. Application Directory Structure (`WebSoundMeter/`)

```text
WebSoundMeter/
├── index.html
├── src/                                       # Domain, state, persistence, audio, DSP, threads, charts, shared-ui, features & app shell
│   ├── main.ts                                # Application bootstrap (`<web-sound-meter-app>` dynamic entry)
│   ├── app/                                   # Root `<web-sound-meter-app>`, role-scoped audio/layout/mixer controllers, URL state, shortcuts & help
│   ├── features/                              # Isolated vertical features (`topbar/`, `tuning/`, `show/`, `mixer-watch/`)
│   ├── shared-ui/                             # Cross-feature UI primitives, controller contracts & formatters
│   ├── charts/                                # `stagebus/charts` adapters + `<wsm-chart-panel>`, `<wsm-chart-header>`, `<wsm-chart-column>`
│   ├── domain/                                # Pure domain models (`workspace/`, `mixer-watch/`, `spl/`, `sources/`, `feedback/`, `measurement/`)
│   ├── state/                                 # `SourceStore`, `AuthoredSourceStore` (`StoredTraceStore`, `VirtualEqStore`, `UnionSourceStore`), `LiveTelemetryFeed`
│   ├── persistence/                           # `workspace-session.ts`, `session-storage.ts`, `mixer-patch-storage.ts`, `calibration-manager.ts`
│   ├── audio/                                 # `AudioEngine`, dual-device capture & `HardwareAudioRouter`
│   ├── dsp/                                   # Pure TypeScript DSP pipelines, `MultiChannelRingBuffer`, SPL history & Feedback Watch detectors
│   └── threads/                               # Worker & AudioWorklet entries (`dsp.worker.ts`, `capture.worklet.ts`)
└── tests/
    ├── integration/                           # analyzer-pipeline, demo-simulator-workflow & ring-buffer suites
    └── e2e/                                   # demo-simulator, live-show-responsive, hardware-pwa-recovery & mixer-watch-feedback specs (port 5173)
```

---

## 3. Keyboard Shortcuts (`src/app/keyboard-shortcuts.ts`)

Routed via `stagebus/ui/keyboard`'s Shadow-DOM-aware `isEditableShortcutTarget` guard so typing in `<input>`, `<textarea>`, or `<select>` elements never triggers global commands:

| Key                                   | Action                                                                                       |
| :------------------------------------ | :------------------------------------------------------------------------------------------- |
| `Cmd / Ctrl + Z`                      | **Undo** last authored source, EQ, or slot configuration edit                                |
| `Cmd / Ctrl + Shift + Z` / `Ctrl + Y` | **Redo** source, EQ, or slot edit                                                            |
| `Space`                               | **Pause / Resume** live measurement and hardware signal generator                            |
| `C`                                   | **Capture** current active trace into a new `StoredSource` snapshot                          |
| `D`                                   | **Apply** the Auto Delay Finder's estimated propagation delay to the active Live Measurement |
| `M`                                   | Add a new simultaneous **Live Measurement** source (`+ Meas`)                                |
| `R`                                   | **Reset** averaging buffers and peak hold accumulators                                       |
| `E`                                   | Create a new **Virtual Parametric EQ** source targeting the active trace                     |
| `U`                                   | Create a new **Math Union** source                                                           |
| `1` / `2` / `3` / `4`                 | Switch viewport between **1**, **2**, **3**, or **4** stacked charts                         |
| `Escape`                              | Close open modal or inspector selection                                                      |
