// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Live Show Mode SPL Compliance, Mixer Input Watch & Responsive Ergonomics
 * Critical User Journeys (CUJ-7 – CUJ-9).
 */

import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc } from 'stagebus/doc-tools';
import { WsmPageDriver } from '../../tests/e2e/wsm-page-driver.ts';
import type { WsmCujRunContext } from './cuj-helpers.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'live-show',
  title: 'Live Show SPL Compliance, Feedback Watch & Responsive Ergonomics',
  summary:
    'Verifies Show mode hardware generator lockout, SPL compliance transitions (`OK → WARN → LIMIT`), `dBA vs dBC` 60-minute trends, UTC CSV export, Mixer Input Watch patch presets, vibrato rejection, culprit attribution + surgical Notch EQ cheat-sheets, all 4 Phone Show tabs, Tablet Portrait split-deck, and Desktop PWA WCO clearance.',
  scriptPath: 'docs/scripts/cuj-live-show.ts',
  journeys: [
    {
      id: 'CUJ-7',
      title:
        'Show Mode Hardware Generator Lockout, SPL Compliance (`OK → WARN → LIMIT`), Trace Modes & CSV Export',
      routes: '`/?mode=show` (Show Mode · Hardware Interface)',
      steps: [
        'Connect USB hardware in Show mode verifying generator lockout and `OK` compliance state.',
        'Tighten thresholds for `▲ WARN` (`94/98 dB`) and `◆ LIMIT` (`91/94 dB`) over seeded 15-minute concert SPL history.',
        'Switch the SPL chart to `dBA vs dBC` and `60m` window, add a second show mic (`+ Mic`), export UTC CSV, and `Reset Log`.',
      ],
      shots: [
        {
          shot: 'cuj07-show-hardware-lockout-ok',
          caption: 'Live Show mode with hardware generator lockout and `OK` compliance status',
        },
        {
          shot: 'cuj07-show-spl-warn',
          caption: 'Seeded 15-minute concert LAeq history in `▲ WARN` threshold state',
        },
        {
          shot: 'cuj07-show-spl-limit',
          caption:
            'Tightened compliance thresholds triggering `◆ LIMIT` alert badge and guide lines',
        },
        {
          shot: 'cuj07-show-dba-vs-dbc-60m',
          caption: '`dBA vs dBC` comparison trace on 60-minute window with dual show mics',
        },
      ],
    },
    {
      id: 'CUJ-8',
      title:
        'Mixer Input Watch, Patch Presets, Vibrato Rejection, Feedback Culprit Attribution & `Notch EQ`',
      routes: '`/?mode=show` · Mixer Input Watch Modal · Tuning Notch EQ',
      steps: [
        'Open `Mixer Input Watch & Patch Presets` modal, enable watching, and save `"Festival Headliner Vox"`.',
        'Verify zero false triggers (`empty-ring-log`) on vibrato vocals (`pa-room-modes`).',
        'Switch to `feedback-ring-demo` attributing `"Culprit: Stage Vox 2 · Ch 2"`, click `Notch EQ` twice, and inspect `"Notch — Stage Vox 2 (Ch 2)"` cheat-sheet in Tuning.',
      ],
      shots: [
        {
          shot: 'cuj08-mixer-watch-modal',
          caption: 'Mixer Input Watch & Patch Presets modal with live dBFS LEDs and saved preset',
        },
        {
          shot: 'cuj08-vibrato-zero-false-alarms',
          caption: 'Empty Feedback Ring Log confirming vibrato vocal rejection',
        },
        {
          shot: 'cuj08-culprit-ring-detected',
          caption:
            'Deduplicated Feedback Ring Log attributing `Stage Vox 2 · Ch 2` with ISO GEQ band',
        },
        {
          shot: 'cuj08-notch-eq-cheat-sheet',
          caption: 'Generated surgical Virtual Notch EQ cheat-sheet in Tuning mode',
        },
      ],
    },
    {
      id: 'CUJ-9',
      title:
        'Responsive Show Ergonomics: All 4 Phone Tabs (`390×844`), Tablet Portrait (`820×1180`) & Desktop WCO',
      routes: '`/?mode=show` (Phone `390×844`, Tablet `820×1180`, Desktop WCO `900×760`)',
      steps: [
        'Phone (`390×844`, touch): Capture all 4 Show tabs (`Spectrum`, `SPL Trend`, `Rings` with WebGL unmounted, and `Mics & Cal` with 1-tap `94 dB Cal` sheet).',
        'Tablet Portrait (`820×1180`, touch): Capture 2-panel stacked charts over 2-column Show bottom deck.',
        'Desktop PWA WCO (`900×760`): Verify `Help ?` and `Layout ▾` stay clear of mocked WCO caption box (`≤ 1 px` horizontal track overflow).',
      ],
      shots: [
        {
          shot: 'cuj09-phone-tab-spectrum',
          caption:
            'Phone Show deck (390×844) `Spectrum` tab with Hero SPL scoreboard and ring banner',
        },
        {
          shot: 'cuj09-phone-tab-spl-trend',
          caption: 'Phone Show deck (390×844) `SPL Trend` tab',
        },
        {
          shot: 'cuj09-phone-tab-rings',
          caption: 'Phone Show deck (390×844) `Rings` tab with Feedback Ring Log (WebGL unmounted)',
        },
        {
          shot: 'cuj09-phone-tab-mics-cal',
          caption: 'Phone Show deck (390×844) `Mics & Cal` tab with 1-tap 94 dB calibrator',
        },
        {
          shot: 'cuj09-phone-mixer-watch-modal',
          caption: 'Phone Show deck (390×844) `Mixer Input Watch & Patch Presets` modal sheet',
        },
        {
          shot: 'cuj09-tablet-portrait-deck',
          caption: 'Tablet Portrait Show split-deck (820×1180)',
        },
        {
          shot: 'cuj09-desktop-wco-clearance',
          caption: 'Desktop PWA Window Controls Overlay topbar clearance check',
        },
      ],
    },
  ],
};

export async function runLiveShowJourneys(ctx: WsmCujRunContext): Promise<void> {
  console.log('Running CUJ suite: live-show (CUJ-7 – CUJ-9)...');

  // CUJ-7: Show Mode Hardware Generator Lockout, SPL Compliance (OK -> WARN -> LIMIT), Trace Modes & CSV Export
  await ctx.runIsolated(async (session) => {
    const { page, baseUrl, snap } = session;
    const wsm = new WsmPageDriver(page);
    await wsm.installMockUsbHardwareInterface(
      'usb-4ch-interface',
      'Focusrite Scarlett 4i4 USB (4ch)',
    );
    await wsm.installSeededShowSplHistory({
      slotIds: ['live-measurement'],
      baseSplDbA: 94.8,
    });
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    // 1. Hardware in Show mode: generator locked out & OK compliance state
    await wsm.selectInputSource('hardware:usb-4ch-interface');
    await wsm.setMode('show');
    await expect(wsm.byTestId('btn-generator-toggle')).toHaveCount(0);
    await wsm.setShowSplThresholds(102, 106);
    await wsm.waitForFrames(10);
    await expect(wsm.byTestId('spl-status-badge')).toContainText(/OK/i);
    await snap('cuj07-show-hardware-lockout-ok');

    // 2. Tighten thresholds for WARN (94 / 98 dB)
    await wsm.setShowSplThresholds(94, 98);
    await wsm.waitForFrames(10);
    await expect(wsm.byTestId('spl-status-badge')).toContainText(/WARN/i);
    await snap('cuj07-show-spl-warn');

    // 3. Tighten thresholds for LIMIT (91 / 94 dB)
    await wsm.setShowSplThresholds(91, 94);
    await wsm.waitForFrames(10);
    await expect(wsm.byTestId('spl-status-badge')).toContainText(/LIMIT/i);
    await snap('cuj07-show-spl-limit');

    // 4. Switch SPL History chart to dBA vs dBC and 60m window, add second show mic
    const historyPanel = wsm.chartPanel(1);
    await historyPanel.getByTestId('select-spl-trace-mode').selectOption('dba-dbc-leq1m');
    await historyPanel.getByTestId('select-spl-window').selectOption('3600');
    await wsm.addShowLiveMic();
    await wsm.waitForFrames(10);
    await snap('cuj07-show-dba-vs-dbc-60m');

    // 5. Export UTC CSV and Reset Log (2-step arm + confirm)
    const csvDownloadPromise = page.waitForEvent('download');
    await wsm.byTestId('btn-export-spl-csv').click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/i);

    const resetBtn = wsm.byTestId('btn-reset-show-log');
    await resetBtn.click();
    await expect(resetBtn).toContainText('Confirm Reset?');
    await resetBtn.click();
    await wsm.waitForFrames(4);
  });

  // CUJ-8: Mixer Input Watch, Patch Presets, Vibrato Rejection, Feedback Culprit Attribution & Notch EQ
  await ctx.runIsolated(async (session) => {
    const { page, baseUrl, snap } = session;
    const wsm = new WsmPageDriver(page);
    await wsm.installSeededShowSplHistory({
      slotIds: ['live-measurement'],
      baseSplDbA: 94.8,
    });
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    // 1. Open Mixer Input Watch & Patch Presets modal, enable & save "Festival Headliner Vox"
    const modal = await wsm.openMixerWatchModal('tuning');
    const enableCheckbox = modal.getByTestId('toggle-mixer-watch-enabled');
    if (!(await enableCheckbox.isChecked())) {
      await enableCheckbox.check();
    }
    await modal.getByTestId('input-mixer-preset-name').fill('Festival Headliner Vox');
    await modal.getByTestId('btn-save-mixer-preset').click();
    await expect(modal.getByTestId('select-mixer-watch-preset')).toContainText(
      'Festival Headliner Vox',
    );
    await wsm.waitForFrames(12);
    await snap('cuj08-mixer-watch-modal');

    // 2. Close modal, enter Show mode on vibrato preset (pa-room-modes) -> zero false alarms
    await page.keyboard.press('Escape');
    await expect(wsm.byTestId('mixer-watch-modal')).not.toBeVisible();
    await wsm.setMode('show');
    await page.waitForTimeout(450);
    await expect(wsm.byTestId('empty-ring-log')).toBeVisible();
    await snap('cuj08-vibrato-zero-false-alarms');

    // 3. Switch to feedback-ring-demo -> attributes Culprit: Stage Vox 2 · Ch 2
    await wsm.selectShowSlotPreset(0, 'feedback-ring-demo');
    const ringList = wsm.byTestId('ring-log-list');
    await expect(ringList).toBeVisible({ timeout: 6000 });
    await expect(ringList).toContainText('Culprit: Stage Vox 2 · Ch 2', { timeout: 6000 });
    await wsm.waitForFrames(8);
    await snap('cuj08-culprit-ring-detected');

    // 4. Click Notch EQ twice on Stage Vox 2 row, verify in-mode confirmation banner & inspect cheat-sheet in Tuning
    const voxRow = ringList.locator('.ring-log-row', { hasText: 'Stage Vox 2' }).first();
    await voxRow.locator('.btn-notch-eq').click();
    const notchBanner = wsm.byTestId('notch-confirm-banner');
    await expect(notchBanner).toBeVisible();
    await expect(notchBanner).toContainText(/Notch EQ:\s*.+\s*·\s*-\d+(\.\d+)?\s*dB\s*·\s*Q\s*\d+/);
    await wsm.waitForUiSettled();
    await voxRow.locator('.btn-notch-eq').click();

    await wsm.setMode('tuning');
    await expect(wsm.app.locator('#source-list, [data-testid="source-list"]')).toContainText(
      'Notch — Stage Vox 2 (Ch 2)',
    );
    await wsm.selectLayout('single');
    await wsm.setChartPlotType(0, 'magnitude');
    await wsm.app.locator('[data-testid^="source-item-eq-"]').first().click();
    await expect(wsm.app.locator('[data-testid^="eq-band-"]').first()).toBeVisible();
    const notchBandCount = await wsm.app.locator('[data-testid^="eq-band-"]').count();
    expect(notchBandCount).toBeGreaterThan(0);
    expect(notchBandCount).toBeLessThanOrEqual(12);
    await wsm.waitForFrames(8);
    await snap('cuj08-notch-eq-cheat-sheet');
  });

  // CUJ-9a: Phone Show Deck (390×844 @ 2x, touch) — all 4 tabs
  await ctx.runIsolated(async (session) => {
    const { page, baseUrl, snap } = session;
    const wsm = new WsmPageDriver(page);
    await wsm.installMockUsbHardwareInterface(
      'usb-4ch-interface',
      'Focusrite Scarlett 4i4 USB (4ch)',
      { withFeedbackRings: true },
    );
    await wsm.installSeededShowSplHistory({
      slotIds: ['live-measurement'],
      baseSplDbA: 94.8,
    });
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    await wsm.selectInputSource('hardware:usb-4ch-interface');
    await wsm.setMode('show');
    await expect(wsm.byTestId('mobile-show-shell')).toBeVisible();
    await wsm.byTestId('mobile-tab-mics').click();
    await wsm.setShowSplThresholds(94, 98);

    // Tab 1: Spectrum
    await wsm.byTestId('mobile-tab-rta').click();
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(1);
    await wsm.waitForFeedbackRing(1);
    await wsm.waitForFrames(8);
    await snap('cuj09-phone-tab-spectrum');

    // Tab 2: SPL Trend
    await wsm.byTestId('mobile-tab-history').click();
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(1);
    await expect(wsm.chartPanel(0).getByTestId('select-spl-window')).toBeVisible();
    await wsm.waitForFrames(8);
    await snap('cuj09-phone-tab-spl-trend');

    // Tab 3: Rings (WebGL unmounted)
    await wsm.byTestId('mobile-tab-rings').click();
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(0);
    await expect(wsm.byTestId('card-feedback-ring-log')).toBeVisible();
    await wsm.waitForUiSettled();
    await snap('cuj09-phone-tab-rings');

    // Tab 4: Mics & Cal + 1-tap 94 dB Cal sheet
    await wsm.byTestId('mobile-tab-mics').click();
    await expect(wsm.byTestId('card-live-mics-watch')).toBeVisible();
    await wsm.app.getByTestId('btn-show-cal-live-measurement').click();
    await expect(page.locator('[data-doc-region="cal-popover"]')).toBeVisible();
    await wsm.waitForUiSettled();
    await snap('cuj09-phone-tab-mics-cal');

    // Mobile Mixer Input Watch modal sheet
    await page.keyboard.press('Escape');
    await wsm.byTestId('btn-open-mixer-watch').click();
    await expect(wsm.byTestId('mixer-watch-modal')).toBeVisible();
    await wsm.waitForUiSettled();
    await snap('cuj09-phone-mixer-watch-modal');

    // Verify mobile Show notch clamping (<= 12 bands, [20, 20000] Hz) and muted EQ suppression
    await page.keyboard.press('Escape');
    await expect(wsm.byTestId('mixer-watch-modal')).not.toBeVisible();
    await wsm.byTestId('mobile-tab-rings').click();
    const mobileNotchBtn = wsm.byTestId('ring-log-list').locator('.btn-notch-eq').first();
    await expect(mobileNotchBtn).toBeVisible();
    await mobileNotchBtn.click();
    await expect(wsm.byTestId('notch-confirm-banner')).toBeVisible();

    await wsm.byTestId('mobile-tab-rta').click();
    const unmutedMobileEqCount = await wsm.app.evaluate(() => {
      const deck = document
        .querySelector('web-sound-meter-app')
        ?.shadowRoot?.querySelector('wsm-mobile-show-deck');
      const col = deck?.shadowRoot?.querySelector('wsm-chart-column') as
        (HTMLElement & { eqBands?: unknown[] | null }) | null;
      return col?.eqBands?.length ?? 0;
    });
    expect(unmutedMobileEqCount).toBeGreaterThan(0);
    expect(unmutedMobileEqCount).toBeLessThanOrEqual(12);

    // Mute active EQ in Tuning and return to mobile Show -> mobile chart must hide EQ handles
    await wsm.setMode('tuning');
    await wsm.app.locator('[data-testid^="source-item-eq-"]').first().click();
    await expect(wsm.byTestId('eq-dsp-muted')).toBeVisible();
    await wsm.byTestId('eq-dsp-muted').check();
    await expect(wsm.byTestId('eq-dsp-muted')).toBeChecked();
    await wsm.setMode('show');
    await expect(wsm.byTestId('mobile-show-shell')).toBeVisible();
    const mutedMobileEq = await wsm.app.evaluate(() => {
      const deck = document
        .querySelector('web-sound-meter-app')
        ?.shadowRoot?.querySelector('wsm-mobile-show-deck');
      const col = deck?.shadowRoot?.querySelector('wsm-chart-column') as
        (HTMLElement & { eqBands?: unknown[] | null }) | null;
      return col ? col.eqBands : 'missing-col';
    });
    expect(mutedMobileEq).toBeNull();
  }, 'mobile');

  // CUJ-9b: Tablet Portrait Show Split-Deck (820×1180 @ 2x, touch)
  await ctx.runIsolated(
    async (session) => {
      const { baseUrl, snap } = session;
      const wsm = new WsmPageDriver(session.page);
      await wsm.installMockUsbHardwareInterface(
        'usb-4ch-interface',
        'Focusrite Scarlett 4i4 USB (4ch)',
        { withFeedbackRings: true },
      );
      await wsm.installSeededShowSplHistory({
        slotIds: ['live-measurement'],
        baseSplDbA: 94.8,
      });
      await wsm.goto(baseUrl);
      await wsm.waitForLiveSignal();

      await wsm.selectInputSource('hardware:usb-4ch-interface');
      await wsm.setMode('show');
      await wsm.setShowSplThresholds(94, 98);
      await wsm.waitForFeedbackRing(1);
      await wsm.waitForFrames(8);
      await expect(wsm.byTestId('show-sidebar')).toBeVisible();
      await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(2);
      await snap('cuj09-tablet-portrait-deck');
    },
    {
      width: 820,
      height: 1180,
      deviceScaleFactor: 2,
      isMobile: false,
      hasTouch: true,
    },
  );

  // CUJ-9c: Desktop PWA Window Controls Overlay clearance (900×760 @ 2x)
  await ctx.runIsolated(
    async (session) => {
      const { page, baseUrl, snap } = session;
      await page.addInitScript(() => {
        const listeners = new Set<() => void>();
        Object.defineProperty(navigator, 'windowControlsOverlay', {
          configurable: true,
          value: {
            visible: true,
            getTitlebarAreaRect: () => ({
              x: 76,
              y: 0,
              width: Math.max(200, window.innerWidth - 76 - 118),
              height: 38,
            }),
            addEventListener: (_t: string, fn: () => void) => listeners.add(fn),
            removeEventListener: (_t: string, fn: () => void) => listeners.delete(fn),
          },
        });
        window.addEventListener('resize', () => {
          for (const fn of listeners) fn();
        });
      });

      const wsm = new WsmPageDriver(page);
      await wsm.installMockUsbHardwareInterface('macbook-mic', 'MacBook Air Microphone');
      await wsm.goto(baseUrl);
      await wsm.selectInputSource('hardware:macbook-mic');
      await wsm.byTestId('btn-stop-hardware').click();
      await wsm.waitForUiSettled();

      const helpBox = await wsm.byTestId('btn-help').boundingBox();
      const layoutMenuBox = await wsm.byTestId('btn-layout-popover').boundingBox();
      expect(helpBox).not.toBeNull();
      expect(layoutMenuBox).not.toBeNull();
      expect(helpBox!.x + helpBox!.width).toBeLessThanOrEqual(900 - 118);
      expect(layoutMenuBox!.x + layoutMenuBox!.width).toBeLessThanOrEqual(900 - 118);

      const overflowPx = await wsm.app.locator('wsm-topbar').evaluate((el) => {
        const track = el.shadowRoot?.querySelector('.sbus-topbar-track') as HTMLElement | null;
        return track ? track.scrollWidth - track.clientWidth : 999;
      });
      expect(overflowPx).toBeLessThanOrEqual(1);
      await snap('cuj09-desktop-wco-clearance');
    },
    {
      width: 900,
      height: 760,
      deviceScaleFactor: 2,
      isMobile: false,
      hasTouch: false,
    },
  );
}
