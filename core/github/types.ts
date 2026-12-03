/**
 * @file types.ts
 * @description Types and error classes for the WebOS GitHub Pull Request analytics client.
 */

export interface GitHubRepoRef {
  readonly owner: string;
  readonly repo: string;
  readonly host: string;
}

export interface GitHubPullRequestItem {
  readonly id: number;
  readonly number: number;
  readonly title: string;
  readonly state: 'open' | 'closed';
  readonly html_url: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly closed_at: string | null;
  readonly merged_at: string | null;
  readonly user?: {
    readonly login: string;
  } | null;
  readonly head?: {
    readonly ref: string;
  } | null;
  readonly base?: {
    readonly ref: string;
  } | null;
}

export type PullRequestClassification = 'open' | 'merged' | 'closed_unmerged';

export interface ClassifiedPullRequest {
  readonly number: number;
  readonly title: string;
  readonly classification: PullRequestClassification;
  readonly state: 'open' | 'closed';
  readonly mergedAt: string | null;
  readonly closedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly author: string | null;
  readonly headRef: string | null;
  readonly baseRef: string | null;
  readonly url: string;
}

export interface PullRequestAnalytics {
  readonly repository: string;
  readonly total: number;
  readonly open: number;
  readonly merged: number;
  readonly closedUnmerged: number;
  readonly closedTotal: number;
  readonly pagesFetched: number;
  readonly authenticated: boolean;
  readonly pullRequests: readonly ClassifiedPullRequest[];
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface GitHubPrClientOptions {
  readonly token?: string;
  readonly apiBaseUrl?: string;
  readonly perPage?: number;
  readonly maxPages?: number;
  readonly fetchImpl?: FetchLike;
  readonly userAgent?: string;
}

export class GitHubApiError extends Error {
  public readonly status: number;
  public readonly endpoint: string;
  public readonly rateLimitRemaining?: string;
  public readonly rateLimitReset?: string;

  constructor(
    message: string,
    status: number,
    endpoint: string,
    rateLimitRemaining?: string,
    rateLimitReset?: string
  ) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.endpoint = endpoint;
    this.rateLimitRemaining = rateLimitRemaining;
    this.rateLimitReset = rateLimitReset;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
