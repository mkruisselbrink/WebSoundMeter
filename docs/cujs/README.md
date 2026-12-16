<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# WebSoundMeter Critical User Journeys (CUJ-1 – CUJ-9)

Reproducible end-to-end **mutating** verification and visual walkthrough of all **9** Critical User Journeys (**41** Retina screenshots). Each domain guide below is generated directly from its co-located Playwright runner in `docs/scripts/` so descriptions, shot lists, and assertions stay 1:1 synchronized.

Regenerate all Retina screenshots and Markdown guides locally at any time (`docs/cujs/images/` is gitignored):

```bash
npm run build && npm run docs:cujs
```

To re-render only the Markdown guides after editing journey prose (without launching Playwright):

```bash
npm run docs:cujs:render
```

## Domain Suites (1:1 Guide ↔ Script Map)

| Domain Guide | Journeys | Screenshots | Executable Script |
| --- | --- | ---: | --- |
| [Audio I/O, Calibration & Offline Resilience](audio-io.md) | CUJ-1 – CUJ-2 | 10 | [`docs/scripts/cuj-audio-io.ts`](../../docs/scripts/cuj-audio-io.ts) |
| [PA Time Alignment & Multi-Mic Spatial Averaging](pa-tuning.md) | CUJ-3 – CUJ-4 | 10 | [`docs/scripts/cuj-pa-tuning.ts`](../../docs/scripts/cuj-pa-tuning.ts) |
| [Virtual Parametric EQ & Predict-to-Measure `.FRD`](eq-and-frd.md) | CUJ-5 – CUJ-6 | 6 | [`docs/scripts/cuj-eq-and-frd.ts`](../../docs/scripts/cuj-eq-and-frd.ts) |
| [Live Show SPL Compliance, Feedback Watch & Responsive Ergonomics](live-show.md) | CUJ-7 – CUJ-9 | 15 | [`docs/scripts/cuj-live-show.ts`](../../docs/scripts/cuj-live-show.ts) |

## Journey Directory

### [Audio I/O, Calibration & Offline Resilience](audio-io.md)

- **CUJ-1** — USB Hardware Routing, Preamp Headroom, Capsule `.cal`, 94 dB SPL Calibration & Clipping Alert (`/?` (Tuning Mode · Hardware USB Interface)) · 6 shots
- **CUJ-2** — Hardware Warm Pause, OS Mic Release (`⏹` / `Shift+Space`), Reload Standby, Help Modal & Offline PWA (`/?` (Hardware Standby · Help Modal · Offline Service Worker)) · 4 shots

### [PA Time Alignment & Multi-Mic Spatial Averaging](pa-tuning.md)

- **CUJ-3** — PA Time Alignment, Sub/Top Crossover Diagnostics, Coherence Blanking & ETC Reflections (`/?` (Tuning Mode · `pa-triple` & `tf-dual`)) · 7 shots
- **CUJ-4** — Multi-Mic Simultaneous Live Slots & N-Input Spatial Power Average (`Math Union`) (`/?layout=tf-dual` (Tuning Mode · Multi-Slot + Math Union)) · 3 shots

### [Virtual Parametric EQ & Predict-to-Measure `.FRD`](eq-and-frd.md)

- **CUJ-5** — Virtual Parametric EQ, Crossovers, `Auto-Match Room`, On-Chart Handles & Bypass (`/?layout=tf-dual` (Tuning Mode · Virtual EQ Inspector)) · 3 shots
- **CUJ-6** — Predict-to-Measure `.FRD` Import, Passband Auto-Normalization, `dB Difference` & `.FRD` Export (`/?layout=tf-dual` (Tuning Mode · Stored Trace & Math Union)) · 3 shots

### [Live Show SPL Compliance, Feedback Watch & Responsive Ergonomics](live-show.md)

- **CUJ-7** — Show Mode Hardware Generator Lockout, SPL Compliance (`OK → WARN → LIMIT`), Trace Modes & CSV Export (`/?mode=show` (Show Mode · Hardware Interface)) · 4 shots
- **CUJ-8** — Mixer Input Watch, Patch Presets, Vibrato Rejection, Feedback Culprit Attribution & `Notch EQ` (`/?mode=show` · Mixer Input Watch Modal · Tuning Notch EQ) · 4 shots
- **CUJ-9** — Responsive Show Ergonomics: All 4 Phone Tabs (`390×844`), Tablet Portrait (`820×1180`) & Desktop WCO (`/?mode=show` (Phone `390×844`, Tablet `820×1180`, Desktop WCO `900×760`)) · 7 shots

> **Non-Visual Automated Coverage:** DSP math, FFT/transfer-function averaging, weighting filters, ring-buffer wrap-around, SPL compliance logging, and IndexedDB persistence are additionally covered by Vitest unit/integration tests (`npm test`) and Playwright E2E specs (`npm run test:e2e`).
