<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# PA Time Alignment & Multi-Mic Spatial Averaging

Verifies impulse-response delay estimation, phase unwrapping, Sub/Top crossover diagnostics, coherence hard-cutoff blanking, Linear vs. ETC dB impulse reflections, simultaneous multi-mic live slots, N-input Power Average (RMS) Math Unions, Undo/Redo, and reload persistence.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-pa-tuning.ts`](../../docs/scripts/cuj-pa-tuning.ts)
- **Coverage:** 2 journeys · 10 Retina screenshots

---

## CUJ-3 — PA Time Alignment, Sub/Top Crossover Diagnostics, Coherence Blanking & ETC Reflections (`/?` (Tuning Mode · `pa-triple` & `tf-dual`))

1. Load unaligned `flat-delayed` (`10.0 ms`, `Ref Delay = 0 ms`) showing wrapped phase and `~10.0 ms` deconvolved `Est Delay`.
2. Click `Find & Apply Delay` (`D`) unwrapping phase flat and centering impulse at `0.0 ms`; capture and rename `"FOH Flat Baseline"`.
3. Switch to `sub-top-misaligned` (`Smoothing: Off`) revealing the `100 Hz` LR24 crossover cancellation notch and `+5.0 ms` sub arrival.
4. Switch to `noisy-crowd`, compare the `Coherence` panel before and after enabling `Hard Cutoff` (`γ² ≥ 50%`) blanking.
5. Switch to `tf-dual` (`Impulse Linear` + `Impulse ETC dB`) on `comb-filtering` exposing early reflections.

![Unaligned `10.0 ms` delay showing wrapped transfer-function phase and `Est Delay`](images/cuj03-unaligned-wrapped-phase.png)

![Locked `10.0 ms` delay unwrapping phase flat alongside captured FOH Flat Baseline](images/cuj03-aligned-baseline-captured.png)

![Active chart hover crosshair and frequency/magnitude readout badge](images/cuj03-chart-hover-readout.png)

![Misaligned `100 Hz` LR24 Sub+Top crossover notch and secondary sub impulse peak](images/cuj03-sub-top-crossover-notch.png)

![Noisy crowd coherence trace before cutoff blanking](images/cuj03-noisy-coherence-panel.png)

![Hard Cutoff (`γ² ≥ 50%`) blanking low-coherence noise bands cleanly](images/cuj03-coherence-hard-cutoff.png)

![`tf-dual` Impulse Linear and ETC dB early-reflection diagnostics](images/cuj03-impulse-linear-and-etc-db.png)

---

## CUJ-4 — Multi-Mic Simultaneous Live Slots & N-Input Spatial Power Average (`Math Union`) (`/?layout=tf-dual` (Tuning Mode · Multi-Slot + Math Union))

1. Add 3 simultaneous live slots (`pa-room-modes`, `comb-filtering`, `flat-delayed`), align each independently, and toggle one hidden.
2. Create a `Power Average (RMS)` Math Union across all 3 mics, exercise Undo/Redo, and verify URL (`?layout=tf-dual`) + IndexedDB reload persistence.

![Three simultaneous live measurement slots with independent alignment and visibility](images/cuj04-three-live-mics-sidebar.png)

![N-input Power Average (RMS) Math Union combining all 3 live mics](images/cuj04-math-union-power-avg.png)

![Reloaded session preserving `?layout=tf-dual`, all 3 live slots, and Math Union](images/cuj04-reloaded-persisted-state.png)
