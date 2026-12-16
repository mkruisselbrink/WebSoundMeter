<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Audio I/O, Calibration & Offline Resilience

Verifies USB hardware routing, generator safety auto-mute, 94 dB pistonphone SPL calibration, capsule `.cal` upload, preamp headroom clipping alerts, warm pause vs. OS mic release, hardware reload standby, Help modal, and cold offline PWA reloads.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-audio-io.ts`](../../docs/scripts/cuj-audio-io.ts)
- **Coverage:** 2 journeys · 10 Retina screenshots

---

## CUJ-1 — USB Hardware Routing, Preamp Headroom, Capsule `.cal`, 94 dB SPL Calibration & Clipping Alert (`/?` (Tuning Mode · Hardware USB Interface))

1. Switch to mocked 4ch USB interface verifying generator auto-mutes (`Gen OFF`), then arm Pink Noise (`-12 dBFS`) and lock loopback delay (`D`).
2. Open `Audio Input & Reference ▾` popover (Auto-Release timer, Ref Channel, Release OS Mic).
3. Open `Calibrate SPL…` popover and apply `94 dB Cal` pistonphone match.
4. Expand `Advanced Settings`, upload 3-column `.cal` file (`M30-Serial-8412.cal`), and verify persistence.
5. Push `Input Gain (dB)` to `+32 dB` triggering `alert-limit` headroom clipping alert, then restore `0 dB`.

![Switched to 4ch USB interface with generator auto-muted (`Gen OFF`)](images/cuj01-hardware-auto-muted.png)

![Pink Noise armed (`-12 dBFS`), live dBFS headroom bars, and locked loopback delay](images/cuj01-hardware-gen-armed-delay-locked.png)

![Audio Input & Reference popover (USB device, Ref Ch, Auto-Release, Release Mic)](images/cuj01-io-routing-popover.png)

![94 dB pistonphone SPL calibrator popover with explicit Close button](images/cuj01-spl-cal-popover.png)

![Advanced Measurement Settings with uploaded 3-column `.cal` curve active](images/cuj01-advanced-settings-mic-cal.png)

![SPL limit alert (`alert-limit` + `◆ LIMIT` badge) triggered at `+32 dB` digital input gain](images/cuj01-headroom-clip-alert.png)

---

## CUJ-2 — Hardware Warm Pause, OS Mic Release (`⏹` / `Shift+Space`), Reload Standby, Help Modal & Offline PWA (`/?` (Hardware Standby · Help Modal · Offline Service Worker))

1. Warm `Pause` (`Space`) keeping the OS `MediaStreamTrack` live, then `Stop` (`⏹`) releasing the OS mic and showing `"OS mic released"` + `"Resume Mic"` banner.
2. Reload in hardware mode verifying deferred-paused standby boot (no unprompted mic access), then resume cleanly.
3. Open `Help ?` modal verifying 4 non-overlapping resource cards and keyboard shortcuts, then toggle `context.setOffline(true)` and reload offline from Service Worker cache.

![Hardware warm pause state (DSP frozen, live mic retained)](images/cuj02-hardware-warm-pause.png)

![Stopped state showing `"OS mic released"` banner and `"Resume Mic"` CTA](images/cuj02-os-mic-released-banner.png)

![Help & Keyboard Shortcuts modal with 4 non-overlapping resource cards](images/cuj02-help-modal.png)

![Cold offline PWA reload rendering live charts from Service Worker cache](images/cuj02-offline-pwa-reload.png)
