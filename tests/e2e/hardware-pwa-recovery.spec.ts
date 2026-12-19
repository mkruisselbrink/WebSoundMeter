// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { startVitePreviewServer } from 'stagebus/doc-tools';
import { WsmPageDriver } from './wsm-page-driver.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

async function allocateEphemeralPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

test.describe('Hardware Audio Stream Standby & Standalone PWA Recovery E2E', () => {
  test('recovers cleanly on standalone PWA relaunch when Hardware mode was saved in localStorage', async ({
    page,
  }) => {
    const wsm = new WsmPageDriver(page);
    await wsm.installMockUsbHardwareInterface('usb-ipad-mic', 'iPad USB Mic');

    // First launch: select Hardware input -> saves audioInputMode='hardware' to localStorage
    await wsm.goto('/');
    await wsm.selectInputSource('hardware:usb-ipad-mic');
    await wsm.waitForLiveSignal();

    // Simulate Home Screen PWA relaunch / reload -> starts deferred-paused with visible Resume Mic banner
    await page.reload();
    const banner = wsm.app.getByTestId('audio-status-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Resume Mic');

    // Selecting an input source directly while deferred-paused unpauses and resumes live sound data
    await wsm.selectInputSource('hardware:usb-ipad-mic');
    await expect(banner).toHaveCount(0);
    await wsm.waitForLiveSignal();

    const readMockTrackState = () =>
      page.evaluate(() => {
        const stream = (window as unknown as { __wstLastMockStream?: MediaStream })
          .__wstLastMockStream;
        return stream?.getAudioTracks()[0]?.readyState ?? 'none';
      });

    // 1. Warm Pause (btn-pause) freezes DSP while keeping the OS MediaStreamTrack 'live'
    const stopBtn = wsm.app.getByTestId('btn-stop-hardware');
    await expect(stopBtn).toBeEnabled();
    await wsm.app.getByTestId('btn-pause').click();
    expect(await readMockTrackState()).toBe('live');
    await expect(banner).toHaveCount(0);

    // 2. Stop button (⏹) releases the OS MediaStreamTrack ('ended'), disables ⏹, and shows status banner
    await stopBtn.click();
    expect(await readMockTrackState()).toBe('ended');
    await expect(stopBtn).toBeDisabled();
    await expect(wsm.app.getByTestId('btn-io-popover')).toContainText('iPad USB Mic · Off');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('OS mic released');
    await expect(banner).toContainText('Resume Mic');

    // 3. Clicking Resume (btn-pause) re-acquires a live MediaStreamTrack and clears the banner
    await wsm.app.getByTestId('btn-pause').click();
    await expect(banner).toHaveCount(0);
    expect(await readMockTrackState()).toBe('live');
    await expect(stopBtn).toBeEnabled();

    // 4. Shift+Space shortcut also disconnects OS mic; IO popover can configure Auto-Release & Reconnect
    await page.keyboard.press('Shift+Space');
    expect(await readMockTrackState()).toBe('ended');
    await expect(banner).toContainText('OS mic released');

    await wsm.app.getByTestId('btn-io-popover').click();
    const autoReleaseSelect = wsm.app.getByTestId('select-auto-release-minutes');
    await expect(autoReleaseSelect).toHaveValue('5');
    await autoReleaseSelect.selectOption('10');
    await wsm.app.getByTestId('btn-popover-disconnect-hw').click();
    await expect(banner).toHaveCount(0);
    expect(await readMockTrackState()).toBe('live');

    // 5. Verify 744px iPad Portrait topbar still fits all controls with the [⏸ | ⏹] Hardware split-pill
    await page.setViewportSize({ width: 744, height: 900 });
    const helpBox = await wsm.app.getByTestId('btn-help').boundingBox();
    expect(helpBox).not.toBeNull();
    expect(helpBox!.x + helpBox!.width).toBeLessThanOrEqual(744);
  });

  test('renders fallback UI and recovers via Reload/Retry when a lazy JS chunk is aborted on production vite preview', async ({
    browser,
  }) => {
    if (!fs.existsSync(path.join(REPO_ROOT, 'dist/index.html'))) {
      execSync('npm run build', { cwd: REPO_ROOT, stdio: 'inherit' });
    }

    const port = await allocateEphemeralPort();
    const preview = await startVitePreviewServer({
      cwd: REPO_ROOT,
      port,
      label: 'WebSoundMeter Production E2E',
    });

    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    try {
      let abortShowChunk = true;
      await page.route('**/assets/wsm-show-sidebar-*.js', (route) => {
        if (abortShowChunk) {
          return route.abort();
        }
        return route.continue();
      });

      const wsm = new WsmPageDriver(page);
      await wsm.goto(preview.url);
      await wsm.waitForLiveSignal();

      // Switch to Show mode while wsm-show-sidebar chunk is aborted -> fallback appears after retries
      await wsm.setMode('show');
      const fallback = wsm.app.getByTestId('show-load-fallback');
      await expect(fallback).toBeVisible({ timeout: 10000 });

      const retryBtn = fallback.getByTestId('lazy-retry-btn');
      const reloadBtn = fallback.getByTestId('lazy-reload-btn');
      await expect(retryBtn).toBeVisible();
      await expect(reloadBtn).toBeVisible();

      // Unblock chunk and verify Retry button attempts recovery (or Reload recovers cleanly)
      abortShowChunk = false;
      await retryBtn.click();

      // Wait briefly to see whether browser ESM recovers on Retry; if browser caches failed ESM URL,
      // Reload button recovers the production view cleanly.
      const showSidebar = wsm.app.getByTestId('show-sidebar');
      const recoveredViaRetry = await showSidebar
        .waitFor({ state: 'visible', timeout: 2000 })
        .then(() => true)
        .catch(() => false);

      if (!recoveredViaRetry) {
        await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), reloadBtn.click()]);
        await expect(wsm.app).toBeVisible();
        await wsm.setMode('show');
      }

      await expect(showSidebar).toBeVisible({ timeout: 10000 });
      await expect(fallback).toHaveCount(0);
    } finally {
      await context.close();
      preview.stop();
    }
  });
});
