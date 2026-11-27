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

Add a scrolling time-frequency **Spectrograph** (and optional 3D/stacked **Waterfall**) plot mode to `<chart-panel>` for visualizing how spectral energy evolves over time during soundcheck and live shows:

- **WebGL2 Ring-Buffer Texture Renderer:**
  - Stream RTA / Measurement spectrum slices into a GPU-resident ring-buffer texture (`R32F` / `RGBA8` LUT-mapped) inside `@foh/charts` so 25–60 FPS scrolling spectrographs allocate zero per-frame JS objects and stay smooth on tablets.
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
- **Impulse Response Windowing (Gated Frequency Response):**
  - Add adjustable left/right time-domain gate markers (cosine-tapered Tukey/Hann window) on the Impulse / ETC plot to isolate the direct arrival from early room reflections and compute a clean, quasi-anechoic gated transfer function from any live or stored measurement.
