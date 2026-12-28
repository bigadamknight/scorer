import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

const resolveManifest = (fromManifest: string, dependency: string) =>
  createRequire(fromManifest).resolve(`${dependency}/package.json`);

const workspaceManifest = (workspace: string) => path.join(repoRoot, workspace, 'package.json');

const webVite = () => resolveManifest(workspaceManifest('apps/web'), 'vite');

// GHSA-p4f5-76q4-ffq7 has a different fix on each major. This repo targets Vite 6.
const isFixedVite6 = (version: string) => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) return false;
  const [major, minor, patch] = match.slice(1).map(Number);
  return major === 6 && (minor > 4 || (minor === 4 && patch >= 6));
};

describe('Vite installation', () => {
  it.each([
    ['5.4.20', false],
    ['6.4.3', false],
    ['6.4.6-beta.1', false],
    ['6.4.6', true],
    ['6.10.0', true],
    ['7.0.0', false]
  ])('checks %s against the Vite 6 advisory floor', (version, expected) => {
    expect(isFixedVite6(version)).toBe(expected);
  });

  it('resolves a fixed Vite 6 release for the web app', () => {
    const { version } = JSON.parse(readFileSync(webVite(), 'utf8'));
    expect(isFixedVite6(version), `web resolves vite ${version}, expected a fixed Vite 6 release`).toBe(true);
  });

  it.each(['packages/schema', 'packages/rules-netball'])('is shared by the web app and Vitest in %s', (workspace) => {
    const vitest = resolveManifest(workspaceManifest(workspace), 'vitest');
    expect(resolveManifest(vitest, 'vite')).toBe(webVite());
  });
});
