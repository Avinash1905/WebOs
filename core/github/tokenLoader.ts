/**
 * @file tokenLoader.ts
 * @description Securely resolves GitHub authentication tokens from environment variables or optional gh CLI.
 */

import { execFileSync } from 'node:child_process';

export interface TokenLoaderOptions {
  readonly allowGhCliFallback?: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

/**
 * Loads a GitHub token securely.
 *
 * Precedence:
 * 1. `GITHUB_TOKEN`
 * 2. `GH_TOKEN`
 * 3. `gh auth token` (only when `allowGhCliFallback` is true)
 *
 * Never throws when unauthenticated; returns `undefined` so public endpoints can still be queried.
 */
export function loadGitHubToken(options: TokenLoaderOptions = {}): string | undefined {
  const env = options.env ?? process.env;

  const primary = env.GITHUB_TOKEN?.trim();
  if (primary) {
    return primary;
  }

  const secondary = env.GH_TOKEN?.trim();
  if (secondary) {
    return secondary;
  }

  if (options.allowGhCliFallback) {
    try {
      const cliToken = execFileSync('gh', ['auth', 'token'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (cliToken) {
        return cliToken;
      }
    } catch {
      // gh CLI unavailable or unauthenticated; remain unauthenticated
    }
  }

  return undefined;
}
