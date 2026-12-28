import type { RepoActivity } from '../types/radar';
import { WINDOW_DAYS } from './radar';

const GITHUB_API_BASE = 'https://api.github.com';
const DAY_MS = 86_400_000;
export const MAX_ACTIVE_REPOS_PER_SYNC = 20;
export const MAX_COMMITS_PER_REPO = 200;

export interface GitHubRateLimitInfo {
  limit: number | null;
  remaining: number | null;
  resetAtMs: number | null;
}

export class GitHubRateLimitError extends Error {
  readonly rateLimit: GitHubRateLimitInfo;
  readonly isAuthenticated: boolean;

  constructor(
    message: string,
    rateLimit: GitHubRateLimitInfo,
    isAuthenticated: boolean
  ) {
    super(message);
    this.name = 'GitHubRateLimitError';
    this.rateLimit = rateLimit;
    this.isAuthenticated = isAuthenticated;
  }
}

export class GitHubApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

export interface RawGitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  fork: boolean;
  private: boolean;
  archived?: boolean;
  pushed_at: string | null;
  owner?: { login?: string };
}

export interface RawGitHubCommit {
  sha: string;
  commit: {
    message?: string;
    author?: { date?: string } | null;
    committer?: { date?: string } | null;
  };
  author?: { login?: string } | null;
}

export interface GitHubSyncResult {
  username: string;
  repos: RepoActivity[];
  rateLimit: GitHubRateLimitInfo;
  usedAuthenticatedApi: boolean;
  truncatedRepoCount: number;
}

export function parseGitHubRateLimit(headers: Headers): GitHubRateLimitInfo {
  const limitRaw = headers.get('x-ratelimit-limit');
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const resetRaw = headers.get('x-ratelimit-reset');
  const retryAfterRaw = headers.get('retry-after');

  const limit = limitRaw !== null ? Number(limitRaw) : null;
  const remaining = remainingRaw !== null ? Number(remainingRaw) : null;

  let resetAtMs: number | null = null;
  if (retryAfterRaw !== null && Number.isFinite(Number(retryAfterRaw))) {
    resetAtMs = Date.now() + Number(retryAfterRaw) * 1000;
  } else if (resetRaw !== null && Number.isFinite(Number(resetRaw))) {
    resetAtMs = Number(resetRaw) * 1000;
  }

  return {
    limit: Number.isFinite(limit) ? limit : null,
    remaining: Number.isFinite(remaining) ? remaining : null,
    resetAtMs,
  };
}

export function filterActivePublicRepos(
  rawRepos: RawGitHubRepo[],
  options: { includeForks: boolean; nowMs?: number }
): RawGitHubRepo[] {
  const nowMs = options.nowMs ?? Date.now();
  const cutoffMs = nowMs - WINDOW_DAYS * DAY_MS;

  return rawRepos
    .filter((repo) => {
      if (repo.private) return false;
      if (repo.archived) return false;
      if (!options.includeForks && repo.fork) return false;
      if (!repo.pushed_at) return false;
      const pushedMs = Date.parse(repo.pushed_at);
      return Number.isFinite(pushedMs) && pushedMs >= cutoffMs;
    })
    .sort((a, b) => Date.parse(b.pushed_at!) - Date.parse(a.pushed_at!));
}

export function extractCommitActivity(
  rawCommits: RawGitHubCommit[],
  options: {
    repoOwnerLogin?: string;
    username: string;
    sinceMs: number;
  }
): {
  commitEpochsMs: number[];
  lastCommitAtMs: number | null;
  lastCommitMessage: string | null;
} {
  const targetUser = options.username.toLowerCase();
  const isOwnerRepo =
    options.repoOwnerLogin?.toLowerCase() === targetUser;

  const matched = rawCommits.filter((c) => {
    const authorLogin = c.author?.login?.toLowerCase();
    if (!authorLogin) {
      // Unlinked commit email: keep on user's own repos, ignore on shared org repos
      return isOwnerRepo;
    }
    return isOwnerRepo || authorLogin === targetUser;
  });

  const epochs: number[] = [];
  let latestMs: number | null = null;
  let latestMsg: string | null = null;

  for (const item of matched) {
    const iso = item.commit.author?.date ?? item.commit.committer?.date;
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms) || ms < options.sinceMs) continue;
    epochs.push(ms);
    if (latestMs === null || ms > latestMs) {
      latestMs = ms;
      latestMsg = item.commit.message?.split('\n')[0]?.trim() || null;
    }
  }

  epochs.sort((a, b) => b - a);

  return {
    commitEpochsMs: epochs.slice(0, MAX_COMMITS_PER_REPO),
    lastCommitAtMs: latestMs,
    lastCommitMessage: latestMsg,
  };
}

async function githubFetch<T>(
  path: string,
  token: string | null,
  fetcher: typeof fetch = fetch
): Promise<{ data: T; status: number; rateLimit: GitHubRateLimitInfo }> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetcher(`${GITHUB_API_BASE}${path}`, { headers });
  const rateLimit = parseGitHubRateLimit(res.headers);

  if (
    res.status === 429 ||
    (res.status === 403 &&
      (rateLimit.remaining === 0 || res.headers.has('retry-after')))
  ) {
    const resetLabel = rateLimit.resetAtMs
      ? `Resets around ${new Date(rateLimit.resetAtMs).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })}.`
      : 'Please wait a bit before retrying.';
    const msg = token
      ? `GitHub API rate limit reached. ${resetLabel}`
      : `Unauthenticated GitHub limit (60/hr) reached. Reconnect GitHub for 5,000/hr or retry later. ${resetLabel}`;
    throw new GitHubRateLimitError(msg, rateLimit, Boolean(token));
  }

  if (res.status === 401) {
    throw new GitHubApiError(
      'GitHub token expired or revoked. Click "Reconnect GitHub" to refresh.',
      401
    );
  }

  if (res.status === 409) {
    // Empty repository (no commits on default branch)
    return { data: [] as unknown as T, status: 409, rateLimit };
  }

  if (!res.ok) {
    let detail = '';
    try {
      const json = (await res.json()) as { message?: string };
      if (json?.message) detail = ` (${json.message})`;
    } catch {
      // ignore non-json error body
    }
    throw new GitHubApiError(
      `GitHub API returned ${res.status}${detail}`,
      res.status
    );
  }

  const data = (await res.json()) as T;
  return { data, status: res.status, rateLimit };
}

export async function syncGitHubActivity(options: {
  token: string | null;
  username: string | null;
  includeForks?: boolean;
  nowMs?: number;
  fetcher?: typeof fetch;
}): Promise<GitHubSyncResult> {
  const fetcher = options.fetcher ?? fetch;
  const nowMs = options.nowMs ?? Date.now();
  const sinceMs = nowMs - WINDOW_DAYS * DAY_MS;
  const sinceIso = new Date(sinceMs).toISOString();
  const token = options.token;

  let resolvedUsername = options.username?.trim() || null;
  let latestRateLimit: GitHubRateLimitInfo = {
    limit: null,
    remaining: null,
    resetAtMs: null,
  };

  if (token && !resolvedUsername) {
    const userRes = await githubFetch<{ login: string }>(
      '/user',
      token,
      fetcher
    );
    resolvedUsername = userRes.data.login;
    latestRateLimit = userRes.rateLimit;
  }

  if (!resolvedUsername && !token) {
    throw new GitHubApiError(
      'Missing GitHub username after reload. Please reconnect GitHub once.',
      400
    );
  }

  const reposEndpoint = token
    ? '/user/repos?visibility=public&affiliation=owner,collaborator&sort=pushed&direction=desc&per_page=100'
    : `/users/${encodeURIComponent(
        resolvedUsername!
      )}/repos?type=owner&sort=pushed&direction=desc&per_page=100`;

  const reposRes = await githubFetch<RawGitHubRepo[]>(
    reposEndpoint,
    token,
    fetcher
  );
  latestRateLimit = reposRes.rateLimit;

  const activeRawRepos = filterActivePublicRepos(reposRes.data, {
    includeForks: Boolean(options.includeForks),
    nowMs,
  });

  const cappedRepos = activeRawRepos.slice(0, MAX_ACTIVE_REPOS_PER_SYNC);
  const truncatedRepoCount = Math.max(
    0,
    activeRawRepos.length - cappedRepos.length
  );

  const syncedRepos: RepoActivity[] = [];
  const usernameForFilter = resolvedUsername ?? '';

  // Fetch in small sequential chunks of 3 to avoid secondary rate limits
  for (let i = 0; i < cappedRepos.length; i += 3) {
    const batch = cappedRepos.slice(i, i + 3);
    const results = await Promise.all(
      batch.map(async (repo) => {
        const commitsRes = await githubFetch<RawGitHubCommit[]>(
          `/repos/${repo.full_name}/commits?since=${encodeURIComponent(
            sinceIso
          )}&per_page=100`,
          token,
          fetcher
        );
        latestRateLimit = commitsRes.rateLimit;

        const activity = extractCommitActivity(commitsRes.data, {
          repoOwnerLogin: repo.owner?.login,
          username: usernameForFilter,
          sinceMs,
        });

        // Skip repos that only had commits by other authors or outside window
        if (activity.commitEpochsMs.length === 0) {
          return null;
        }

        const item: RepoActivity = {
          repoId: String(repo.id),
          name: repo.name,
          fullName: repo.full_name,
          htmlUrl: repo.html_url,
          description: repo.description ?? '',
          language: repo.language ?? null,
          isFork: repo.fork,
          pushedAtMs: Date.parse(repo.pushed_at ?? '') || nowMs,
          lastCommitAtMs: activity.lastCommitAtMs,
          lastCommitMessage: activity.lastCommitMessage,
          commitEpochsMs: activity.commitEpochsMs,
        };
        return item;
      })
    );

    for (const item of results) {
      if (item) syncedRepos.push(item);
    }
  }

  return {
    username: resolvedUsername ?? '',
    repos: syncedRepos,
    rateLimit: latestRateLimit,
    usedAuthenticatedApi: Boolean(token),
    truncatedRepoCount,
  };
}
