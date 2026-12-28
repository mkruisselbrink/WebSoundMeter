// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render helper for the Service Worker update-ready and offline chunk-preload
 * `<sbus-status-banner>` strip above `<web-sound-meter-app>`.
 */

import 'stagebus/define/sbus-status-banner';
import { PRELOAD_OFFLINE_MESSAGE, type ShellWindowController } from 'stagebus/ui/controllers';
import { html, nothing, type TemplateResult } from 'lit';

/** Renders the dismissible SW update banner or offline preload failure banner when active. */
export function renderSwStatusBanner(
  shellWindow: ShellWindowController,
): TemplateResult | typeof nothing {
  if (shellWindow.swUpdateReady && !shellWindow.swUpdateDismissed) {
    return html`
      <sbus-status-banner
        data-testid="wsm-sw-update-banner"
        .open=${true}
        tone="info"
        .message=${shellWindow.updateOrOfflineMessage ?? ''}
      >
        <div slot="actions" class="wsm-banner-actions">
          <button
            type="button"
            class="sbus-btn sbus-btn-primary wsm-banner-btn"
            data-testid="wsm-sw-update-btn"
            @click=${() => shellWindow.applyServiceWorkerUpdate()}
          >
            Update now
          </button>
          <button
            type="button"
            class="sbus-btn wsm-banner-btn"
            data-testid="wsm-sw-dismiss-btn"
            aria-label="Dismiss update banner"
            @click=${() => shellWindow.dismissServiceWorkerUpdate()}
          >
            Dismiss
          </button>
        </div>
      </sbus-status-banner>
    `;
  }

  if (shellWindow.preloadErrorOffline) {
    return html`
      <sbus-status-banner
        data-testid="wsm-preload-offline-banner"
        .open=${true}
        tone="warning"
        .message=${shellWindow.updateOrOfflineMessage ?? PRELOAD_OFFLINE_MESSAGE}
      ></sbus-status-banner>
    `;
  }

  return nothing;
}
