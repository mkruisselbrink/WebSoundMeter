<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Live Show SPL Compliance, Feedback Watch & Responsive Ergonomics

Verifies Show mode hardware generator lockout, SPL compliance transitions (`OK → WARN → LIMIT`), `dBA vs dBC` 60-minute trends, UTC CSV export, Mixer Input Watch patch presets, vibrato rejection, culprit attribution + surgical Notch EQ cheat-sheets, all 4 Phone Show tabs, Tablet Portrait split-deck, and Desktop PWA WCO clearance.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-live-show.ts`](../../docs/scripts/cuj-live-show.ts)
- **Coverage:** 3 journeys · 15 Retina screenshots

---

## CUJ-7 — Show Mode Hardware Generator Lockout, SPL Compliance (`OK → WARN → LIMIT`), Trace Modes & CSV Export (`/?mode=show` (Show Mode · Hardware Interface))

1. Connect USB hardware in Show mode verifying generator lockout and `OK` compliance state.
2. Tighten thresholds for `▲ WARN` (`94/98 dB`) and `◆ LIMIT` (`91/94 dB`) over seeded 15-minute concert SPL history.
3. Switch the SPL chart to `dBA vs dBC` and `60m` window, add a second show mic (`+ Mic`), export UTC CSV, and `Reset Log`.

![Live Show mode with hardware generator lockout and `OK` compliance status](images/cuj07-show-hardware-lockout-ok.png)

![Seeded 15-minute concert LAeq history in `▲ WARN` threshold state](images/cuj07-show-spl-warn.png)

![Tightened compliance thresholds triggering `◆ LIMIT` alert badge and guide lines](images/cuj07-show-spl-limit.png)

![`dBA vs dBC` comparison trace on 60-minute window with dual show mics](images/cuj07-show-dba-vs-dbc-60m.png)

---

## CUJ-8 — Mixer Input Watch, Patch Presets, Vibrato Rejection, Feedback Culprit Attribution & `Notch EQ` (`/?mode=show` · Mixer Input Watch Modal · Tuning Notch EQ)

1. Open `Mixer Input Watch & Patch Presets` modal, enable watching, and save `"Festival Headliner Vox"`.
2. Verify zero false triggers (`empty-ring-log`) on vibrato vocals (`pa-room-modes`).
3. Switch to `feedback-ring-demo` attributing `"Culprit: Stage Vox 2 · Ch 2"`, click `Notch EQ` twice, and inspect `"Notch — Stage Vox 2 (Ch 2)"` cheat-sheet in Tuning.

![Mixer Input Watch & Patch Presets modal with live dBFS LEDs and saved preset](images/cuj08-mixer-watch-modal.png)

![Empty Feedback Ring Log confirming vibrato vocal rejection](images/cuj08-vibrato-zero-false-alarms.png)

![Deduplicated Feedback Ring Log attributing `Stage Vox 2 · Ch 2` with ISO GEQ band](images/cuj08-culprit-ring-detected.png)

![Generated surgical Virtual Notch EQ cheat-sheet in Tuning mode](images/cuj08-notch-eq-cheat-sheet.png)

---

## CUJ-9 — Responsive Show Ergonomics: All 4 Phone Tabs (`390×844`), Tablet Portrait (`820×1180`) & Desktop WCO (`/?mode=show` (Phone `390×844`, Tablet `820×1180`, Desktop WCO `900×760`))

1. Phone (`390×844`, touch): Capture all 4 Show tabs (`Spectrum`, `SPL Trend`, `Rings` with WebGL unmounted, and `Mics & Cal` with 1-tap `94 dB Cal` sheet).
2. Tablet Portrait (`820×1180`, touch): Capture 2-panel stacked charts over 2-column Show bottom deck.
3. Desktop PWA WCO (`900×760`): Verify `Help ?` and `Layout ▾` stay clear of mocked WCO caption box (`≤ 1 px` horizontal track overflow).

![Phone Show deck (390×844) `Spectrum` tab with Hero SPL scoreboard and ring banner](images/cuj09-phone-tab-spectrum.png)

![Phone Show deck (390×844) `SPL Trend` tab](images/cuj09-phone-tab-spl-trend.png)

![Phone Show deck (390×844) `Rings` tab with Feedback Ring Log (WebGL unmounted)](images/cuj09-phone-tab-rings.png)

![Phone Show deck (390×844) `Mics & Cal` tab with 1-tap 94 dB calibrator](images/cuj09-phone-tab-mics-cal.png)

![Phone Show deck (390×844) `Mixer Input Watch & Patch Presets` modal sheet](images/cuj09-phone-mixer-watch-modal.png)

![Tablet Portrait Show split-deck (820×1180)](images/cuj09-tablet-portrait-deck.png)

![Desktop PWA Window Controls Overlay topbar clearance check](images/cuj09-desktop-wco-clearance.png)
