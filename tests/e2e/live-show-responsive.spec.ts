// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import type { Route } from '@playwright/test';
import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { WsmPageDriver } from './wsm-page-driver.ts';

test.describe('Live Show Responsive Deck, Tablet Grid & WCO Layout E2E', () => {
  test('adapts Live Show Mode across Handheld Phone (< 680px), Tablet Portrait (820x1180), and WCO desktop', async ({
    page,
    browser,
  }) => {
    const wsm = new WsmPageDriver(page);

    // 1. Handheld Phone Portrait (390 x 844) with delayed lazy chunk -> cold-load skeleton -> mobile Show deck
    let releaseDeck!: () => void;
    const deckGate = new Promise<void>((resolve) => {
      releaseDeck = resolve;
    });
    let markDeckContinued!: () => void;
    const deckContinued = new Promise<void>((resolve) => {
      markDeckContinued = resolve;
    });
    const deckRouteHandler = async (route: Route): Promise<void> => {
      await deckGate;
      await route.continue();
      markDeckContinued();
    };
    await page.route('**/wsm-mobile-show-deck*', deckRouteHandler);

    await page.setViewportSize({ width: 390, height: 844 });
    await wsm.goto('/?mode=show');
    await expect(wsm.app.getByTestId('show-loading-skeleton')).toBeVisible();
    await expect(wsm.app.getByTestId('mobile-show-shell')).toHaveCount(0);

    releaseDeck();
    await deckContinued;
    await wsm.waitForLiveSignal();

    await expect(wsm.app.getByTestId('show-loading-skeleton')).toHaveCount(0);
    await expect(wsm.app.getByTestId('mobile-show-shell')).toBeVisible();
    await page.unroute('**/wsm-mobile-show-deck*', deckRouteHandler);
    await expect(wsm.app.getByTestId('show-sidebar')).toHaveCount(0);
    await expect(wsm.app.getByTestId('spl-status-badge')).toBeVisible();

    // Spectrum tab mounts exactly 1 <wsm-chart-panel> (RTA)
    await expect(wsm.app.getByTestId('mobile-tab-rta')).toHaveAttribute('aria-selected', 'true');
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(1);

    // Switch to SPL Trend tab -> still mounts only 1 <wsm-chart-panel> (SPL History)
    await wsm.app.getByTestId('mobile-tab-history').click();
    await expect(wsm.app.getByTestId('mobile-tab-history')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(1);
    await expect(wsm.chartPanel(0).getByTestId('select-spl-window')).toBeVisible();

    // Switch to Rings tab -> unmounts WebGL chart panels and shows Feedback Ring Log card
    await wsm.app.getByTestId('mobile-tab-rings').click();
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(0);
    await expect(wsm.app.getByTestId('card-feedback-ring-log')).toBeVisible();

    // Switch to Mics & Cal tab -> shows Live Mics & Limits cards and 1-tap 94 dB SPL Calibration
    await wsm.app.getByTestId('mobile-tab-mics').click();
    await expect(wsm.app.getByTestId('card-live-mics-watch')).toBeVisible();
    await expect(wsm.app.getByTestId('card-show-limits-export')).toBeVisible();

    await wsm.app.getByTestId('btn-show-cal-live-measurement').click();
    await wsm.app.getByRole('button', { name: '94 dB Cal' }).click();
    await expect(wsm.app.getByTestId('spl-main-value')).toContainText('94.', {
      timeout: 3000,
    });

    // 2. Tablet Portrait (820 x 1180) -> Full-width charts stacked over 2-column Show bottom deck
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(wsm.app.getByTestId('mobile-show-shell')).toHaveCount(0);
    await expect(wsm.app.getByTestId('show-sidebar')).toBeVisible();
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(2);

    const chartsBox = await wsm.app.locator('.charts-column').boundingBox();
    const sidebarBox = await wsm.app.getByTestId('show-sidebar').boundingBox();
    const micsCardBox = await wsm.app.getByTestId('card-live-mics-watch').boundingBox();
    const ringsCardBox = await wsm.app.getByTestId('card-feedback-ring-log').boundingBox();

    expect(chartsBox).not.toBeNull();
    expect(sidebarBox).not.toBeNull();
    expect(micsCardBox).not.toBeNull();
    expect(ringsCardBox).not.toBeNull();
    expect(chartsBox!.y + chartsBox!.height).toBeLessThanOrEqual(sidebarBox!.y + 2);
    expect(micsCardBox!.x + micsCardBox!.width).toBeLessThanOrEqual(ringsCardBox!.x + 2);

    // 3. Verify ALL topbar controls (1x, 2x, 3x, layout popover, and Help ?) fit inside iPad
    // Portrait (768px & 820px) and iPad Landscape (1024px & 1180px) with `pointer: coarse`!
    const ipadCtx = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
    });
    try {
      const ipadPage = await ipadCtx.newPage();
      const ipadWsm = new WsmPageDriver(ipadPage);
      await ipadWsm.goto('/?mode=show');
      await ipadWsm.waitForLiveSignal();

      for (const width of [744, 768, 820, 1024, 1180]) {
        await ipadPage.setViewportSize({ width, height: 900 });
        for (const mode of ['show', 'tuning'] as const) {
          await ipadWsm.setMode(mode);
          const layout3xBox = await ipadWsm.app.getByTestId('btn-layout-3x').boundingBox();
          const helpBox = await ipadWsm.app.getByTestId('btn-help').boundingBox();
          expect(layout3xBox).not.toBeNull();
          expect(helpBox).not.toBeNull();
          expect(layout3xBox!.x + layout3xBox!.width).toBeLessThanOrEqual(width);
          expect(helpBox!.x + helpBox!.width).toBeLessThanOrEqual(width);
        }
      }
    } finally {
      await ipadCtx.close();
    }

    // 4. Desktop PWA Window Controls Overlay (macOS traffic lights = 76px left, Chrome WCO icons = 118px right):
    // Verify zero clipping/overflow in Show & Tuning modes with a long Hardware Standby device name
    const wcoCtx = await browser.newContext({
      viewport: { width: 1512, height: 900 },
    });
    try {
      const wcoPage = await wcoCtx.newPage();
      await wcoPage.addInitScript(() => {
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

      const wcoWsm = new WsmPageDriver(wcoPage);
      await wcoWsm.installMockUsbHardwareInterface('macbook-mic', 'MacBook Air Microphone');
      await wcoWsm.goto('/');
      await wcoWsm.selectInputSource('hardware:macbook-mic');
      await wcoWsm.byTestId('btn-stop-hardware').click();

      for (const width of [1512, 1440, 1320, 1180, 960, 820]) {
        await wcoPage.setViewportSize({ width, height: 900 });
        for (const mode of ['show', 'tuning'] as const) {
          await wcoWsm.setMode(mode);
          await wcoWsm.waitForUiSettled();

          const helpBox = await wcoWsm.byTestId('btn-help').boundingBox();
          const layoutMenuBox = await wcoWsm.byTestId('btn-layout-popover').boundingBox();
          expect(helpBox).not.toBeNull();
          expect(layoutMenuBox).not.toBeNull();
          // Right edge of Help & Layout controls must stay completely clear of the 118px right WCO caption box
          expect(helpBox!.x + helpBox!.width).toBeLessThanOrEqual(width - 118);
          expect(layoutMenuBox!.x + layoutMenuBox!.width).toBeLessThanOrEqual(width - 118);

          // Track must not horizontally overflow/clip any child control
          const overflowPx = await wcoWsm.app.locator('wsm-topbar').evaluate((el) => {
            const track = el.shadowRoot?.querySelector('.sbus-topbar-track') as HTMLElement | null;
            return track ? track.scrollWidth - track.clientWidth : 999;
          });
          expect(overflowPx).toBeLessThanOrEqual(1);
        }
      }
    } finally {
      await wcoCtx.close();
    }
  });
});
