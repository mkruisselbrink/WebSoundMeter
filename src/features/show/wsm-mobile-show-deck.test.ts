// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { appShellStyles } from '../../app/app-shell.css.js';
import { WsmMobileShowDeck } from './wsm-mobile-show-deck.js';

describe('WsmMobileShowDeck & appShellStyles PWA standalone safe-area layout', () => {
  it('guards the mobile Show tab bar and scroll pane against Android standalone bottom bar overlap', () => {
    const cssText = WsmMobileShowDeck.styles.map((s) => s.toString()).join('\n');
    expect(cssText).toContain('padding-bottom: max(4px, env(safe-area-inset-bottom, 0px))');
    expect(cssText).toContain('@media (display-mode: standalone) and (pointer: coarse)');
    expect(cssText).toContain('padding-bottom: max(24px, env(safe-area-inset-bottom, 0px))');
    expect(cssText).toContain(
      'scroll-padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px))',
    );
  });

  it('sizes the root app shell to 100% of the clamped body height rather than overflowing 100dvh', () => {
    const shellCss = appShellStyles.map((s) => s.toString()).join('\n');
    expect(shellCss).toContain('height: 100%;');
    expect(shellCss).toContain('min-height: 0;');
    expect(shellCss).not.toContain('height: 100dvh;');
  });
});
