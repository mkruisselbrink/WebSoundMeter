# WebSoundMeter Roadmap & Deferred Work

This document tracks planned DSP engine upgrades, visualization modes, and measurement workflow refinements for `WebSoundMeter`.

---

## 1. Multi-Time-Window (MTW / LTW) Transfer Function

Currently, `TransferFunctionAnalyzer` operates on a single user-selected FFT size (`1024`–`32768` samples), forcing a trade-off between low-frequency bin resolution (requiring long windows) and high-frequency time-responsiveness / room-reflection rejection (favoring short windows).

- **Log-Time-Windowed / Multi-Band FFT Bank:**
  - Run parallel octave-band (or log-time-windowed) FFT analysis windows inside `dsp.worker.ts`—using long windows (`>= 16384` samples) below `250 Hz` for crisp sub/low-mid frequency resolution and progressively shorter windows (`256`–`2048` samples) in the midrange and highs to reject late room reflections and track rapid adjustments instantaneously.
- **Unified Log-Spaced Transfer Function Output:**
  - Stitch band-specific cross-spectra ($G_{rm}$, $G_{rr}$, $G_{mm}$) across seamless crossover frequencies onto a single uniform `SourceData` log-frequency grid so Magnitude, Phase, Coherence ($\gamma^2$), and Group Delay stay directly compatible with Stored Traces, Virtual Parametric EQ, Math Union, and `.FRD` export.
- **Selectable Transform Mode:**
  - Expose `MTW (Multi-Time-Window)` alongside fixed Radix-2 FFT sizes in the Topbar transform selector so operators can switch between constant-bandwidth FFT and constant-Q MTW analysis.

---

## 2. Spectrograph / Waterfall Time-Frequency View

Add a scrolling time-frequency **Spectrograph** (and optional 3D/stacked **Waterfall**) plot mode to `<wsm-chart-panel>` for visualizing how spectral energy evolves over time during soundcheck and live shows:

- **WebGL2 Ring-Buffer Texture Renderer:**
  - Stream RTA / Measurement spectrum slices into a GPU-resident ring-buffer texture (`R32F` / `RGBA8` LUT-mapped) inside `stagebus/charts` so 25–60 FPS scrolling spectrographs allocate zero per-frame JS objects and stay smooth on tablets.
- **Show & Tuning Ergonomics:**
  - Support configurable time span (`10 s`, `30 s`, `60 s`, `5 min`), dynamic range floor/ceiling (`dBFS` / `dB SPL`), colormap selection, and synchronized frequency-axis alignment with stacked Magnitude/RTA panels.
  - Overlay **Feedback Watch** pitch-locked tracks directly onto the spectrograph timeline so engineers can visually distinguish persistent room rings from brief musical transients.

---

## 3. DSP, Averaging & Impulse Windowing Polish

Close the remaining DSP gaps between the current single-window analyzer and full-featured acoustic measurement workflows:

- **4th-Order Bessel LPF Averaging:**
  - Upgrade the `'lpf'` averaging mode in `TransferFunctionAnalyzer` from a 1st-order RC exponential smoother to a true 4th-order Bessel low-pass filter (`0.25`, `0.5`, `1.0`, `2.0 Hz` cutoffs) for sharper transient settling with minimal overshoot.
- **Infinite Averaging Mode:**
  - Add an `'infinite'` cumulative averaging mode (`1/N` running mean since reset) alongside `Off`, `FIFO`, and `LPF` for ultra-low-variance noise-floor measurements and reference trace captures.
- **Impulse Response Windowing & Frequency-Dependent Windowing (FDW):**
  - Add adjustable left/right time-domain gate markers (cosine-tapered Tukey/Hann window) on the Impulse / ETC plot to isolate the direct arrival from early room reflections and compute a clean, quasi-anechoic gated transfer function from any live or stored measurement.
  - Support **Frequency-Dependent Windowing (FDW)** (e.g., 6-cycle or 15-cycle constant-Q windows) on stored impulse responses—applying long time windows at low frequencies and progressively shorter reflection-rejecting windows at high frequencies as the stored-trace counterpart to MTW.

---

## 4. Smoothing, Phase Diagnostics & Trace Ergonomics

Expand frequency-domain smoothing, phase decomposition, and multi-trace comparison tools to speed up room and PA tuning:

- **Variable & Psychoacoustic Smoothing:**
  - Add **Variable Smoothing** (unsmoothed below ~100 Hz to expose low-frequency room modes clearly, transitioning smoothly to `1/6`–`1/3` octave in the midrange and highs to tame comb-filter clutter) and **Psychoacoustic Smoothing** (weighting audible peaks more heavily than narrow inaudible dips) alongside existing fixed fractional-octave options.
- **Minimum Phase, Excess Phase & Excess Group Delay:**
  - Compute the **Minimum Phase** response via Hilbert transform of the magnitude response and subtract it from measured phase/group delay to expose **Excess Phase** and **Excess Group Delay**—making it immediately obvious which response anomalies are minimum-phase (invertible with IIR parametric EQ) versus non-minimum-phase room cancellations.
- **Spatial Alignment & Trace Normalization Utilities:**
  - Add a **Time-Aligned Vector Average** option in `Math Union` that automatically aligns arrival times across multi-position mic captures before averaging so spatial averages preserve phase rather than comb-filtering.
  - Add a quick **"Align SPL at Cursor"** level-normalization action for comparing stored traces captured at different gains.
- **Audio Interface Loopback Calibration:**
  - Support measuring and storing a **soundcard / interface loopback calibration** curve (DAC→ADC magnitude and phase roll-off) alongside existing microphone `.cal` files.

---

## 5. Interactive Alignment & Target-Curve Auto-EQ

Build higher-level tuning workflows on top of `WebSoundMeter`'s existing `Math Union` (`union-source.ts`) and Virtual Parametric EQ (`auto-eq-matcher.ts`) engines:

- **Interactive Sub-to-Main Alignment Tool:**
  - Provide a dedicated alignment workflow that pairs two stored traces (e.g., `Sub` and `Main`), lets the engineer scrub a delay slider, toggle polarity, or click **"Align phase at cursor"** / **"Align impulse peaks"**, and previews the live predicted vector sum and phase delta in real time before committing delay values to a system processor.
- **Editable Target / House Curves & Constrained Auto-EQ:**
  - Upgrade `synthesizeRoomMatchEqBands` to target configurable **House Curves** (e.g., LF shelf tilt, HF roll-off, or imported `.txt` target curves) rather than only a flat baseline.
  - Expose explicit optimization constraints—**max boost** (defaulting to `0 dB` for live PA headroom safety), **max individual cut**, **frequency range** (e.g., below room Schroeder frequency)—plus filter-set export for external DSP processors.

---

## 6. One-Shot Farina Log-Sweep Capture, THD & Room Decay Metrics

Complement real-time dual-FFT pink-noise analysis with a high-SNR single-shot swept-sine measurement mode for quiet pre-show venue checkouts and room diagnostics:

- **One-Shot Farina Log-Sweep Capture (+ Acoustic Timing Reference):**
  - Add a single-shot logarithmic sine sweep capture pipeline with Farina deconvolution and an optional **acoustic timing reference chirp**, enabling phase-accurate captures with a single measurement microphone and no hardware loopback cable while gaining 20–30 dB of low-frequency SNR over pink noise.
- **Harmonic Distortion (`THD`, `H2`, `H3`) Extraction:**
  - Extract negative-time harmonic impulse products from Farina log-sweep deconvolution to plot per-frequency `THD`, `H2`, and `H3`—helping engineers quickly spot damaged compression drivers, rubbing voice coils, rattling grilles, or overdriven subwoofers during PA verification.
- **Room Decay & Clarity Metrics (`RT60`, `T20`, `T30`, `EDT`, `C50`, `C80`):**
  - Compute Schroeder backward integration on captured impulse responses to report per-octave and 1/3-octave reverberation times (`EDT`, `T20`, `T30` / `RT60`) alongside speech and music clarity indices (`C50`, `C80`), helping distinguish reverberant room issues from EQ-able tonal imbalances.
