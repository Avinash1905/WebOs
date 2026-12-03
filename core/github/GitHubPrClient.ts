/**
 * @file GitHubPrClient.ts
 * @description Modular GitHub Pull Request REST API client with Link-header pagination and state classification.
 */

import { loadGitHubToken } from './tokenLoader.js';
import {
  type ClassifiedPullRequest,
  type FetchLike,
  GitHubApiError,
  type GitHubPrClientOptions,
  type GitHubPullRequestItem,
  type GitHubRepoRef,
  type PullRequestAnalytics,
  type PullRequestClassification,
} from './types.js';

const DEFAULT_API_BASE = 'https://api.github.com';
const DEFAULT_PER_PAGE = 100;
const DEFAULT_MAX_PAGES = 100;

/**
 * Parses an RFC 5988 `Link` header and extracts the `rel="next"` URL if present.
 */
export function parseNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) {
    return null;
  }

  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = /<([^>]+)>\s*;\s*rel="([^"]+)"/i.exec(part.trim());
    if (match && match[2] === 'next' && match[1]) {
      return match[1];
    }
  }
  return null;
}

/**
 * Classifies a GitHub PR into `open`, `merged`, or `closed_unmerged`.
 * Note: GitHub returns `state: "closed"` for both merged and unmerged closed PRs;
 * `merged_at !== null` distinguishes merged PRs.
 */
export function classifyPullRequest(pr: GitHubPullRequestItem): ClassifiedPullRequest {
  let classification: PullRequestClassification;
  if (pr.state === 'open') {
    classification = 'open';
  } else if (pr.merged_at) {
    classification = 'merged';
  } else {
    classification = 'closed_unmerged';
  }

  return {
    number: pr.number,
    title: pr.title,
    classification,
    state: pr.state,
    mergedAt: pr.merged_at ?? null,
    closedAt: pr.closed_at ?? null,
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    author: pr.user?.login ?? null,
    headRef: pr.head?.ref ?? null,
    baseRef: pr.base?.ref ?? null,
    url: pr.html_url,
  };
}

export class GitHubPrClient {
  private readonly token?: string;
  private readonly apiBaseUrl: string;
  private readonly perPage: number;
  private readonly maxPages: number;
  private readonly fetchImpl: FetchLike;
  private readonly userAgent: string;

  constructor(options: GitHubPrClientOptions = {}) {
    this.token = options.token?.trim() || loadGitHubToken();
    this.apiBaseUrl = (options.apiBaseUrl ?? DEFAULT_API_BASE).replace(/\/+$/, '');
    this.perPage = Math.min(Math.max(options.perPage ?? DEFAULT_PER_PAGE, 1), 100);
    this.maxPages = Math.max(options.maxPages ?? DEFAULT_MAX_PAGES, 1);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.userAgent = options.userAgent ?? 'WebOS-GitHub-PR-Analytics/1.0';

    if (typeof this.fetchImpl !== 'function') {
      throw new Error('No fetch implementation available for GitHubPrClient.');
    }
  }

  public isAuthenticated(): boolean {
    return Boolean(this.token);
  }

  /**
   * Fetches all pull requests across all pages (`state=all`) and computes accurate counts.
   */
  public async fetchPullRequestAnalytics(
    repoRef: Pick<GitHubRepoRef, 'owner' | 'repo'>
  ): Promise<PullRequestAnalytics> {
    const owner = encodeURIComponent(repoRef.owner);
    const repo = encodeURIComponent(repoRef.repo);

    let nextUrl: string | null =
      `${this.apiBaseUrl}/repos/${owner}/${repo}/pulls?state=all&per_page=${this.perPage}&page=1&sort=created&direction=asc`;

    const seenNumbers = new Set<number>();
    const classified: ClassifiedPullRequest[] = [];
    let pagesFetched = 0;

    while (nextUrl && pagesFetched < this.maxPages) {
      pagesFetched += 1;
      const response = await this.fetchImpl(nextUrl, {
        method: 'GET',
        headers: this.buildHeaders(),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        const remaining = response.headers.get('x-ratelimit-remaining') ?? undefined;
        const reset = response.headers.get('x-ratelimit-reset') ?? undefined;
        throw new GitHubApiError(
          `GitHub API request failed (${response.status} ${response.statusText}) for ${repoRef.owner}/${repoRef.repo}: ${bodyText.slice(0, 200)}`,
          response.status,
          nextUrl,
          remaining,
          reset
        );
      }

      const pageItems = (await response.json()) as GitHubPullRequestItem[];
      if (!Array.isArray(pageItems)) {
        throw new GitHubApiError(
          'Unexpected non-array response from GitHub Pulls API.',
          response.status,
          nextUrl
        );
      }

      for (const item of pageItems) {
        if (!seenNumbers.has(item.number)) {
          seenNumbers.add(item.number);
          classified.push(classifyPullRequest(item));
        }
      }

      const linkNext = parseNextLink(response.headers.get('link'));
      if (linkNext) {
        nextUrl = linkNext;
      } else if (pageItems.length === this.perPage) {
        nextUrl =
          `${this.apiBaseUrl}/repos/${owner}/${repo}/pulls?state=all&per_page=${this.perPage}&page=${pagesFetched + 1}&sort=created&direction=asc`;
      } else {
        nextUrl = null;
      }
    }

    let open = 0;
    let merged = 0;
    let closedUnmerged = 0;

    for (const pr of classified) {
      if (pr.classification === 'open') {
        open += 1;
      } else if (pr.classification === 'merged') {
        merged += 1;
      } else {
        closedUnmerged += 1;
      }
    }

    return {
      repository: `${repoRef.owner}/${repoRef.repo}`,
      total: classified.length,
      open,
      merged,
      closedUnmerged,
      closedTotal: merged + closedUnmerged,
      pagesFetched,
      authenticated: this.isAuthenticated(),
      pullRequests: classified,
    };
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': this.userAgent,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    return headers;
  }
}
