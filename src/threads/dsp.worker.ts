// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Dedicated Background DSP Web Worker entrypoint (`dsp.worker.ts`), wiring a 40 ms
 * wall-clock tick loop and `self.onmessage` to `DspWorkerRuntime`.
 */

import type { WorkerInboundMessage } from '../dsp/dsp-worker-protocol.js';
import { DspWorkerRuntime } from '../dsp/dsp-worker-runtime.js';

const runtime = new DspWorkerRuntime((msg) => self.postMessage(msg));

let lastTickTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

function tick(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dtSeconds = (now - lastTickTime) / 1000.0;
  lastTickTime = now;
  if (!runtime.isPaused) {
    runtime.tick(dtSeconds, Date.now());
  }
}

setInterval(tick, 40);

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  if (event.data) {
    runtime.handleMessage(event.data);
  }
};
