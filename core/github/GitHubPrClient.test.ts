import { describe, expect, it, vi } from 'vitest';
import {
  GitHubApiError,
  GitHubPrClient,
  type GitHubPullRequestItem,
  classifyPullRequest,
  loadGitHubToken,
  parseGitHubRemoteUrl,
  parseNextLink,
  resolveRepoFromGitConfig,
} from './index.js';

function makePr(
  number: number,
  state: 'open' | 'closed',
  mergedAt: string | null = null
): GitHubPullRequestItem {
  return {
    id: 1000 + number,
    number,
    title: `PR #${number}`,
    state,
    html_url: `https://github.com/Avinash1905/WebOs/pull/${number}`,
    created_at: '2026-10-22T06:00:00Z',
    updated_at: '2026-12-03T06:00:00Z',
    closed_at: state === 'closed' ? '2026-12-03T06:00:00Z' : null,
    merged_at: mergedAt,
    user: { login: 'Avinash1905' },
    head: { ref: `feat/batch-${number}` },
    base: { ref: 'main' },
  };
}

describe('parseGitHubRemoteUrl', () => {
  it('parses HTTPS URLs with and without .git suffix', () => {
    expect(parseGitHubRemoteUrl('https://github.com/Avinash1905/WebOs.git')).toEqual({
      host: 'github.com',
      owner: 'Avinash1905',
      repo: 'WebOs',
    });
    expect(parseGitHubRemoteUrl('https://github.com/Avinash1905/WebOs/')).toEqual({
      host: 'github.com',
      owner: 'Avinash1905',
      repo: 'WebOs',
    });
  });

  it('parses SSH SCP-style and ssh:// URLs', () => {
    expect(parseGitHubRemoteUrl('git@github.com:Avinash1905/WebOs.git')).toEqual({
      host: 'github.com',
      owner: 'Avinash1905',
      repo: 'WebOs',
    });
    expect(parseGitHubRemoteUrl('ssh://git@github.com/Avinash1905/WebOs.git')).toEqual({
      host: 'github.com',
      owner: 'Avinash1905',
      repo: 'WebOs',
    });
  });

  it('parses owner/repo slug and rejects invalid inputs', () => {
    expect(parseGitHubRemoteUrl('Avinash1905/WebOs')).toEqual({
      host: 'github.com',
      owner: 'Avinash1905',
      repo: 'WebOs',
    });
    expect(() => parseGitHubRemoteUrl('')).toThrow();
    expect(() => parseGitHubRemoteUrl('https://github.com/only-owner')).toThrow();
    expect(() => parseGitHubRemoteUrl('not a valid remote')).toThrow();
  });

  it('resolves repository dynamically from local git origin remote', async () => {
    const ref = await resolveRepoFromGitConfig(process.cwd());
    expect(ref.owner).toBe('Avinash1905');
    expect(ref.repo).toBe('WebOs');
  });
});

describe('loadGitHubToken', () => {
  it('prefers GITHUB_TOKEN over GH_TOKEN and trims whitespace', () => {
    expect(
      loadGitHubToken({
        env: { GITHUB_TOKEN: '  primary-val  ', GH_TOKEN: 'secondary-val' },
      })
    ).toBe('primary-val');

    expect(
      loadGitHubToken({
        env: { GITHUB_TOKEN: '   ', GH_TOKEN: ' secondary-val ' },
      })
    ).toBe('secondary-val');

    expect(
      loadGitHubToken({
        env: {},
        allowGhCliFallback: false,
      })
    ).toBeUndefined();
  });
});

describe('GitHubPrClient pagination & classification', () => {
  it('extracts rel="next" URL from Link headers', () => {
    const header =
      '<https://api.github.com/repos/Avinash1905/WebOs/pulls?page=2>; rel="next", ' +
      '<https://api.github.com/repos/Avinash1905/WebOs/pulls?page=5>; rel="last"';
    expect(parseNextLink(header)).toBe(
      'https://api.github.com/repos/Avinash1905/WebOs/pulls?page=2'
    );
    expect(parseNextLink(null)).toBeNull();
  });

  it('classifies open, merged, and closed-unmerged PRs accurately', () => {
    expect(classifyPullRequest(makePr(1, 'open', null)).classification).toBe('open');
    expect(
      classifyPullRequest(makePr(2, 'closed', '2026-12-03T05:55:00Z')).classification
    ).toBe('merged');
    expect(classifyPullRequest(makePr(3, 'closed', null)).classification).toBe(
      'closed_unmerged'
    );
  });

  it('paginates across multiple pages and aggregates exact PR counts', async () => {
    const page1 = [
      makePr(1, 'open', null),
      makePr(2, 'closed', '2026-12-03T05:55:00Z'),
    ];
    const page2 = [
      makePr(3, 'closed', '2026-12-03T05:56:00Z'),
      makePr(4, 'closed', null),
    ];

    const fetchMock = vi
      .fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(page1), {
          status: 200,
          headers: {
            'content-type': 'application/json',
            link: '<https://api.github.com/repos/Avinash1905/WebOs/pulls?state=all&per_page=2&page=2>; rel="next"',
          },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(page2), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        })
      );

    const client = new GitHubPrClient({
      token: 'sample-auth-value-1',
      perPage: 2,
      fetchImpl: fetchMock,
    });

    const analytics = await client.fetchPullRequestAnalytics({
      owner: 'Avinash1905',
      repo: 'WebOs',
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const firstHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(firstHeaders.Authorization).toBe('Bearer sample-auth-value-1');

    expect(analytics.repository).toBe('Avinash1905/WebOs');
    expect(analytics.total).toBe(4);
    expect(analytics.open).toBe(1);
    expect(analytics.merged).toBe(2);
    expect(analytics.closedUnmerged).toBe(1);
    expect(analytics.closedTotal).toBe(3);
    expect(analytics.pagesFetched).toBe(3);
    expect(analytics.authenticated).toBe(true);
  });

  it('throws GitHubApiError on HTTP failures without exposing credential', async () => {
    const sampleCredential = ['sample', 'cred', 'do-not-leak'].join('-');
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
        status: 403,
        statusText: 'Forbidden',
        headers: {
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1796280000',
        },
      })
    );

    const client = new GitHubPrClient({
      token: sampleCredential,
      fetchImpl: fetchMock,
    });

    try {
      await client.fetchPullRequestAnalytics({ owner: 'Avinash1905', repo: 'WebOs' });
      expect.fail('Expected GitHubApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(GitHubApiError);
      const apiErr = err as GitHubApiError;
      expect(apiErr.status).toBe(403);
      expect(apiErr.rateLimitRemaining).toBe('0');
      expect(apiErr.message).not.toContain(sampleCredential);
    }
  });
});
