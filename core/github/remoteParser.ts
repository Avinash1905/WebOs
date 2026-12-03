/**
 * @file remoteParser.ts
 * @description Parses GitHub repository owner/name from HTTPS, SSH, or slug strings and Git config.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitHubRepoRef } from './types.js';

const execFileAsync = promisify(execFile);

const VALID_SEGMENT = /^[A-Za-z0-9_.-]+$/;

function sanitizeRepoName(rawRepo: string): string {
  const withoutTrailingSlash = rawRepo.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('.git')
    ? withoutTrailingSlash.slice(0, -4)
    : withoutTrailingSlash;
}

function buildRef(host: string, owner: string, repo: string, original: string): GitHubRepoRef {
  const cleanOwner = owner.trim();
  const cleanRepo = sanitizeRepoName(repo.trim());

  if (!VALID_SEGMENT.test(cleanOwner) || !VALID_SEGMENT.test(cleanRepo)) {
    throw new Error(`Invalid GitHub owner/repository identifier in '${original}'.`);
  }

  return {
    host: host.toLowerCase(),
    owner: cleanOwner,
    repo: cleanRepo,
  };
}

/**
 * Parses a GitHub remote URL or `owner/repo` slug into `{ host, owner, repo }`.
 *
 * Supported formats:
 * - `https://github.com/owner/repo.git`
 * - `https://github.com/owner/repo`
 * - `http://github.com/owner/repo.git`
 * - `git@github.com:owner/repo.git`
 * - `ssh://git@github.com/owner/repo.git`
 * - `owner/repo`
 */
export function parseGitHubRemoteUrl(remoteUrl: string): GitHubRepoRef {
  const trimmed = remoteUrl.trim();
  if (!trimmed) {
    throw new Error('Git remote URL cannot be empty.');
  }

  // SCP-style SSH: git@github.com:owner/repo.git
  const scpMatch = /^[^@]+@([^:]+):([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(trimmed);
  if (scpMatch) {
    const [, host, owner, repo] = scpMatch;
    if (!host || !owner || !repo) {
      throw new Error(`Unable to parse SSH Git remote '${remoteUrl}'.`);
    }
    return buildRef(host, owner, repo, remoteUrl);
  }

  // URL-style: https://..., http://..., ssh://git@...
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(`Malformed Git remote URL '${remoteUrl}'.`);
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length !== 2) {
      throw new Error(
        `Expected '<owner>/<repo>' path in Git remote URL '${remoteUrl}', got '${parsed.pathname}'.`
      );
    }

    return buildRef(parsed.hostname, segments[0]!, segments[1]!, remoteUrl);
  }

  // Short slug: owner/repo
  const slugSegments = trimmed.split('/').filter(Boolean);
  if (slugSegments.length === 2 && !trimmed.includes(':')) {
    return buildRef('github.com', slugSegments[0]!, slugSegments[1]!, remoteUrl);
  }

  throw new Error(`Unsupported GitHub remote format: '${remoteUrl}'.`);
}

/**
 * Resolves the GitHub repository owner/name from a local Git working tree's remote configuration.
 */
export async function resolveRepoFromGitConfig(
  cwd: string = process.cwd(),
  remoteName: string = 'origin'
): Promise<GitHubRepoRef> {
  const { stdout } = await execFileAsync('git', ['remote', 'get-url', remoteName], { cwd });
  return parseGitHubRemoteUrl(stdout);
}
