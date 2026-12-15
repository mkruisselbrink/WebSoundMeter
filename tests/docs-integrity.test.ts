// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Verifies that all relative Markdown links/images across the repository and all
 * icon/screenshot paths declared in `public/manifest.webmanifest` resolve cleanly.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function collectMarkdownFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'dist', 'coverage'].includes(entry.name)) continue;
      results.push(...collectMarkdownFiles(abs));
    } else if (entry.name.endsWith('.md')) {
      results.push(abs);
    }
  }
  return results.sort();
}

describe('Documentation & PWA manifest integrity', () => {
  it('resolves every relative Markdown link and image path within the repository', () => {
    const mdFiles = collectMarkdownFiles(REPO_ROOT);
    expect(mdFiles.length).toBeGreaterThan(0);

    const broken: string[] = [];
    for (const file of mdFiles) {
      const relFile = path.relative(REPO_ROOT, file);
      const raw = fs.readFileSync(file, 'utf8');
      const cleaned = raw.replace(/```[\s\S]*?```/g, '').replace(/<!--[\s\S]*?-->/g, '');
      const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;

      for (const match of cleaned.matchAll(linkRe)) {
        const rawTarget = match[1].trim();
        if (/^(https?:|mailto:|#)/.test(rawTarget)) continue;
        const target = rawTarget.split('#')[0].split('?')[0];
        if (!target) continue;

        const resolved = path.resolve(path.dirname(file), target);
        const insideRepo = resolved === REPO_ROOT || resolved.startsWith(REPO_ROOT + path.sep);
        if (!insideRepo || !fs.existsSync(resolved)) {
          broken.push(`${relFile} -> ${rawTarget}`);
        }
      }
    }

    expect(broken).toEqual([]);
  });

  it('resolves every icon and screenshot path in public/manifest.webmanifest', () => {
    const manifestPath = path.join(REPO_ROOT, 'public/manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      icons?: ReadonlyArray<{ src: string }>;
      screenshots?: ReadonlyArray<{ src: string }>;
    };

    const assetPaths = [
      ...(manifest.icons ?? []).map((i) => i.src),
      ...(manifest.screenshots ?? []).map((s) => s.src),
    ];
    expect(assetPaths.length).toBeGreaterThan(0);

    const missing = assetPaths.filter((assetSrc) => {
      const rel = assetSrc.replace(/^\.\//, '');
      return !fs.existsSync(path.join(REPO_ROOT, 'public', rel));
    });

    expect(missing).toEqual([]);
  });
});
