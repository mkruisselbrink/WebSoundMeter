// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Audio I/O, Calibration, Hardware Standby & Offline PWA Critical User Journeys (CUJ-1 – CUJ-2).
 */

import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc } from 'stagebus/doc-tools';
import { WsmPageDriver } from '../../tests/e2e/wsm-page-driver.ts';
import { SAMPLE_MIC_CALIBRATION, type WsmCujRunContext } from './cuj-helpers.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'audio-io',
  title: 'Audio I/O, Calibration & Offline Resilience',
  summary:
    'Verifies USB hardware routing, generator safety auto-mute, 94 dB pistonphone SPL calibration, capsule `.cal` upload, preamp headroom clipping alerts, warm pause vs. OS mic release, hardware reload standby, Help modal, and cold offline PWA reloads.',
  scriptPath: 'docs/scripts/cuj-audio-io.ts',
  journeys: [
    {
      id: 'CUJ-1',
      title:
        'USB Hardware Routing, Preamp Headroom, Capsule `.cal`, 94 dB SPL Calibration & Clipping Alert',
      routes: '`/?` (Tuning Mode · Hardware USB Interface)',
      steps: [
        'Switch to mocked 4ch USB interface verifying generator auto-mutes (`Gen OFF`), then arm Pink Noise (`-12 dBFS`) and lock loopback delay (`D`).',
        'Open `Audio Input & Reference ▾` popover (Auto-Release timer, Ref Channel, Release OS Mic).',
        'Open `Calibrate SPL…` popover and apply `94 dB Cal` pistonphone match.',
        'Expand `Advanced Settings`, upload 3-column `.cal` file (`M30-Serial-8412.cal`), and verify persistence.',
        'Push `Input Gain (dB)` to `+32 dB` triggering `alert-limit` headroom clipping alert, then restore `0 dB`.',
      ],
      shots: [
        {
          shot: 'cuj01-hardware-auto-muted',
          caption: 'Switched to 4ch USB interface with generator auto-muted (`Gen OFF`)',
        },
        {
          shot: 'cuj01-hardware-gen-armed-delay-locked',
          caption:
            'Pink Noise armed (`-12 dBFS`), live dBFS headroom bars, and locked loopback delay',
        },
        {
          shot: 'cuj01-io-routing-popover',
          caption:
            'Audio Input & Reference popover (USB device, Ref Ch, Auto-Release, Release Mic)',
        },
        {
          shot: 'cuj01-spl-cal-popover',
          caption: '94 dB pistonphone SPL calibrator popover with explicit Close button',
        },
        {
          shot: 'cuj01-advanced-settings-mic-cal',
          caption: 'Advanced Measurement Settings with uploaded 3-column `.cal` curve active',
        },
        {
          shot: 'cuj01-headroom-clip-alert',
          caption:
            'SPL limit alert (`alert-limit` + `◆ LIMIT` badge) triggered at `+32 dB` digital input gain',
        },
      ],
    },
    {
      id: 'CUJ-2',
      title:
        'Hardware Warm Pause, OS Mic Release (`⏹` / `Shift+Space`), Reload Standby, Help Modal & Offline PWA',
      routes: '`/?` (Hardware Standby · Help Modal · Offline Service Worker)',
      steps: [
        'Warm `Pause` (`Space`) keeping the OS `MediaStreamTrack` live, then `Stop` (`⏹`) releasing the OS mic and showing `"OS mic released"` + `"Resume Mic"` banner.',
        'Reload in hardware mode verifying deferred-paused standby boot (no unprompted mic access), then resume cleanly.',
        'Open `Help ?` modal verifying 4 non-overlapping resource cards and keyboard shortcuts, then toggle `context.setOffline(true)` and reload offline from Service Worker cache.',
      ],
      shots: [
        {
          shot: 'cuj02-hardware-warm-pause',
          caption: 'Hardware warm pause state (DSP frozen, live mic retained)',
        },
        {
          shot: 'cuj02-os-mic-released-banner',
          caption: 'Stopped state showing `"OS mic released"` banner and `"Resume Mic"` CTA',
        },
        {
          shot: 'cuj02-help-modal',
          caption: 'Help & Keyboard Shortcuts modal with 4 non-overlapping resource cards',
        },
        {
          shot: 'cuj02-offline-pwa-reload',
          caption: 'Cold offline PWA reload rendering live charts from Service Worker cache',
        },
      ],
    },
  ],
};

export async function runAudioIoJourneys(ctx: WsmCujRunContext): Promise<void> {
  console.log('Running CUJ suite: audio-io (CUJ-1 – CUJ-2)...');

  // CUJ-1: USB Hardware Routing, Preamp Headroom, Capsule .cal, 94 dB SPL Calibration & Clipping Alert
  await ctx.runIsolated(async (session) => {
    const { page, baseUrl, snap } = session;
    const wsm = new WsmPageDriver(page);
    await wsm.installMockUsbHardwareInterface(
      'usb-4ch-interface',
      'Focusrite Scarlett 4i4 USB (4ch)',
    );
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    // 1. Switch to 4ch USB interface and verify generator auto-mutes (Gen OFF)
    await wsm.selectInputSource('hardware:usb-4ch-interface');
    await wsm.waitForFrames(6);
    const genBtn = wsm.byTestId('btn-generator-toggle');
    await expect(genBtn).toHaveAttribute('aria-pressed', 'false');
    await snap('cuj01-hardware-auto-muted');

    // 2. Arm Pink Noise and lock loopback delay
    await wsm.toggleGenerator();
    await expect(genBtn).toHaveAttribute('aria-pressed', 'true');
    await wsm.waitForFrames(10);
    await wsm.applyAutoDelay();
    await wsm.waitForFrames(10);
    await expect(wsm.byTestId('input-dbfs-meter-strip')).toBeVisible();
    const lockedDelay = Number(await wsm.byTestId('input-ref-delay-ms').inputValue());
    expect(lockedDelay).toBeGreaterThan(2);
    await snap('cuj01-hardware-gen-armed-delay-locked');

    // 3. Verify Audio Input & Reference popover controls and snap it open
    await wsm.byTestId('btn-io-popover').click();
    await expect(wsm.byTestId('select-ref-channel')).toBeVisible();
    await expect(wsm.byTestId('select-auto-release-minutes')).toBeVisible();
    await expect(wsm.byTestId('btn-popover-disconnect-hw')).toBeVisible();
    await wsm.waitForUiSettled();
    await snap('cuj01-io-routing-popover');
    await wsm.byTestId('btn-io-popover').click();

    await wsm.byTestId('btn-calibrate-spl').click();
    await expect(page.locator('[data-doc-region="cal-popover"]')).toBeVisible();
    await wsm.app.getByRole('button', { name: '94 dB Cal' }).click();
    await wsm.waitForFrames(6);
    await expect
      .poll(
        async () => {
          const raw = (await wsm.byTestId('spl-main-value').textContent()) ?? '';
          const spl = Number.parseFloat(raw);
          return Number.isFinite(spl) && spl >= 93.4 && spl <= 94.6 ? true : raw.trim();
        },
        { timeout: 4000 },
      )
      .toBe(true);
    await wsm.byTestId('btn-calibrate-spl').click();
    await expect(page.locator('[data-doc-region="cal-popover"]')).toBeVisible();
    await wsm.waitForUiSettled();
    await snap('cuj01-spl-cal-popover');
    await wsm.byTestId('btn-close-spl-cal-popover').click();

    // 4. Expand Advanced Settings & upload 3-column .cal file
    await wsm.toggleAdvancedMeasurementSettings();
    await expect(wsm.byTestId('select-fft-size')).toBeVisible();
    await wsm.uploadCalibrationText('M30-Serial-8412.cal', SAMPLE_MIC_CALIBRATION);
    await wsm.waitForFrames(6);
    await expect(wsm.byTestId('select-calibration-curve')).toContainText('M30-Serial-8412.cal');
    await wsm.app.locator('.sidebar').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await wsm.waitForUiSettled();
    await snap('cuj01-advanced-settings-mic-cal');

    // 5. Push Input Gain to +32 dB triggering alert-limit clipping alert, then restore 0 dB
    const gainInput = wsm.app.getByLabel('Input Gain (dB)');
    const splBar = wsm.byTestId('spl-meter-bar');
    await gainInput.fill('32');
    await gainInput.press('Enter');
    await expect(splBar).toHaveClass(/alert-limit/, { timeout: 5000 });
    await snap('cuj01-headroom-clip-alert');

    await gainInput.fill('0');
    await gainInput.press('Enter');
    await expect(splBar).not.toHaveClass(/alert-limit/, { timeout: 5000 });
  });

  // CUJ-2: Hardware Warm Pause, OS Mic Release, Reload Standby, Help Modal & Offline PWA
  await ctx.runIsolated(async (session) => {
    const { page, context, baseUrl, snap } = session;
    const wsm = new WsmPageDriver(page);
    await wsm.installMockUsbHardwareInterface(
      'usb-4ch-interface',
      'Focusrite Scarlett 4i4 USB (4ch)',
    );
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    await wsm.selectInputSource('hardware:usb-4ch-interface');
    await wsm.waitForLiveSignal();

    const readMockTrackState = () =>
      page.evaluate(() => {
        const stream = (window as unknown as { __wstLastMockStream?: MediaStream })
          .__wstLastMockStream;
        return stream?.getAudioTracks()[0]?.readyState ?? 'none';
      });

    // 1. Warm Pause keeps MediaStreamTrack 'live' without banner
    await wsm.byTestId('btn-pause').click();
    expect(await readMockTrackState()).toBe('live');
    await expect(wsm.byTestId('audio-status-banner')).toHaveCount(0);
    await snap('cuj02-hardware-warm-pause');

    // 2. Stop button (⏹) releases OS mic ('ended') and shows status banner
    const stopBtn = wsm.byTestId('btn-stop-hardware');
    await stopBtn.click();
    expect(await readMockTrackState()).toBe('ended');
    await expect(stopBtn).toBeDisabled();
    const banner = wsm.byTestId('audio-status-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('OS mic released');
    await expect(banner).toContainText('Resume Mic');
    await snap('cuj02-os-mic-released-banner');

    // 3. Reload in hardware mode -> deferred-paused standby boot, then resume cleanly
    await page.reload();
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Resume Mic');
    await wsm.byTestId('btn-pause').click();
    await expect(banner).toHaveCount(0);
    expect(await readMockTrackState()).toBe('live');
    await wsm.waitForLiveSignal();

    // 4. Open Help ? modal verifying 4 non-overlapping resource cards
    await wsm.byTestId('btn-help').click();
    await expect(wsm.byTestId('help-modal')).toBeVisible();
    const cardBoxes = await wsm.app
      .locator('sbus-help-modal .resource-card')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    expect(cardBoxes).toHaveLength(4);
    expect(cardBoxes[0].bottom).toBeLessThanOrEqual(cardBoxes[2].top);
    expect(cardBoxes[1].bottom).toBeLessThanOrEqual(cardBoxes[3].top);
    await snap('cuj02-help-modal');
    await page.keyboard.press('Escape');
    await expect(wsm.byTestId('help-modal')).not.toBeVisible();

    // 5. Switch to Simulator and arm generator so cold offline reload renders live charts cleanly from SW cache
    await wsm.selectInputSource('simulator');
    const simGenBtn = wsm.byTestId('btn-generator-toggle');
    if ((await simGenBtn.getAttribute('aria-pressed')) !== 'true') {
      await wsm.toggleGenerator();
    }
    await wsm.waitForLiveSignal();
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(wsm.app).toBeVisible();
      await wsm.waitForLiveSignal();
      await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(3);
      await snap('cuj02-offline-pwa-reload');
    } finally {
      await context.setOffline(false);
    }
  });
}
