// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Application entry point registering the offline service worker and mounting the WebSoundMeter shell.
 */

import { registerOfflineServiceWorker } from 'stagebus/pwa/client';
import './src/ui/app-shell.js';

void registerOfflineServiceWorker();
