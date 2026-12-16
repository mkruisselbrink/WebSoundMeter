<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Virtual Parametric EQ & Predict-to-Measure `.FRD`

Verifies Virtual Parametric EQ crossovers (`LR24`), `Auto-Match Room`, manual peaking bands with Gain/Delay/Polarity DSP controls, Bypass toggle with Undo/Redo, synthetic `.FRD` import with passband auto-normalization, `.FRD` export, and binary Measured-minus-Predicted `dB Difference`.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-eq-and-frd.ts`](../../docs/scripts/cuj-eq-and-frd.ts)
- **Coverage:** 2 journeys · 6 Retina screenshots

---

## CUJ-5 — Virtual Parametric EQ, Crossovers, `Auto-Match Room`, On-Chart Handles & Bypass (`/?layout=tf-dual` (Tuning Mode · Virtual EQ Inspector))

1. Target `"FOH Room Avg"`, configure `LR24` HPF (`80 Hz`), and run `Auto-Match Room`.
2. Add a manual peaking band and adjust Output Gain, Electronic Delay, and Polarity (`Ø`), verifying on-chart numbered EQ handles.
3. Toggle `Mute/Bypass` comparing processed vs. bypassed curve and verify Undo/Redo.

![Virtual Parametric EQ with LR24 HPF, Auto-Match Room cuts, and numbered on-chart handles](images/cuj05-virtual-eq-auto-match.png)

![Manual peaking band plus Output Gain, Electronic Delay, and Polarity (`Ø`)](images/cuj05-virtual-eq-manual-band-dsp.png)

![Bypassed Virtual EQ state comparing raw room curve](images/cuj05-virtual-eq-bypassed.png)

---

## CUJ-6 — Predict-to-Measure `.FRD` Import, Passband Auto-Normalization, `dB Difference` & `.FRD` Export (`/?layout=tf-dual` (Tuning Mode · Stored Trace & Math Union))

1. Import a synthetic absolute-SPL `.FRD` verifying automatic `200 Hz–2 kHz` passband normalization onto the `0 dB` transfer-function axis.
2. Nudge Gain/Delay offsets in `Stored Trace Inspector` and trigger `Export .FRD`.
3. Build a binary `Math Union` (`dB Difference A / B`) isolating room/rigging error.

![Imported absolute-SPL `.FRD` auto-normalized onto `0 dB` transfer-function axis](images/cuj06-frd-imported-normalized.png)

![Stored Trace Inspector with Gain/Delay offset nudges and Export `.FRD`](images/cuj06-stored-trace-offsets-export.png)

![Binary Math Union computing Measured-minus-Predicted `dB Difference (A / B)`](images/cuj06-measured-minus-predicted-diff.png)
