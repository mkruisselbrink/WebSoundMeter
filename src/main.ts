// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Application entry point registering the offline service worker, requesting persistent
 * browser storage, and mounting the WebSoundMeter shell.
 */

import { registerOfflineServiceWorker, requestPersistentStorage } from 'stagebus/pwa/client';
import './app/web-sound-meter-app.js';

void registerOfflineServiceWorker(undefined, { baseUrl: import.meta.env.BASE_URL });
void requestPersistentStorage();
