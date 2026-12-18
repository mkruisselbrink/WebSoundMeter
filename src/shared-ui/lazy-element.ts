// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Deduplicated dynamic custom-element module loader for code-split views and modals.
 */

const pendingLoads = new Map<string, Promise<void>>();

/** Lazily loads and registers a custom element module once per tag name. */
export function lazyElement(tag: string, loader: () => Promise<unknown>): Promise<void> {
  if (typeof customElements !== 'undefined' && customElements.get(tag)) {
    return Promise.resolve();
  }
  let p = pendingLoads.get(tag);
  if (!p) {
    p = loader()
      .then(() => undefined)
      .catch((err) => {
        pendingLoads.delete(tag);
        throw err;
      });
    pendingLoads.set(tag, p);
  }
  return p;
}
