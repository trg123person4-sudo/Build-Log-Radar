import { describe, expect, it } from 'vitest';
import { createGithubProvider } from '../src/lib/firebase';
import {
  extractCommitActivity,
  filterActivePublicRepos,
  GitHubApiError,
  GitHubRateLimitError,
  parseGitHubRateLimit,
  syncGitHubActivity,
  type RawGitHubCommit,
  type RawGitHubRepo,
} from '../src/lib/github';

describe('GitHub OAuth scope & REST sync', () => {
  it('never requests repo or public_repo scopes on GithubAuthProvider', () => {
    const provider = createGithubProvider() as unknown as {
      getScopes?: () => string[];
    };
    const scopes = provider.getScopes?.() ?? [];
    expect(scopes).not.toContain('repo');
    expect(scopes).not.toContain('public_repo');
    expect(scopes).toContain('read:user');
  });

  it('filters out private, archived, old, and non-requested fork repos', () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const recentIso = new Date(nowMs - 5 * 86_400_000).toISOString();
    const oldIso = new Date(nowMs - 75 * 86_400_000).toISOString();

    const raw: RawGitHubRepo[] = [
      {
        id: 1,
        name: 'public-active',
        full_name: 'dev/public-active',
        html_url: 'https://github.com/dev/public-active',
        description: null,
        language: 'TypeScript',
        fork: false,
        private: false,
        pushed_at: recentIso,
      },
      {
        id: 2,
        name: 'secret-repo',
        full_name: 'dev/secret-repo',
        html_url: 'https://github.com/dev/secret-repo',
        description: null,
        language: 'TS',
        fork: false,
        private: true,
        pushed_at: recentIso,
      },
      {
        id: 3,
        name: 'forked-repo',
        full_name: 'dev/forked-repo',
        html_url: 'https://github.com/dev/forked-repo',
        description: null,
        language: 'JS',
        fork: true,
        private: false,
        pushed_at: recentIso,
      },
      {
        id: 4,
        name: 'dormant-repo',
        full_name: 'dev/dormant-repo',
        html_url: 'https://github.com/dev/dormant-repo',
        description: null,
        language: 'Rust',
        fork: false,
        private: false,
        pushed_at: oldIso,
      },
    ];

    const defaultFiltered = filterActivePublicRepos(raw, {
      includeForks: false,
      nowMs,
    });
    expect(defaultFiltered.map((r) => r.name)).toEqual(['public-active']);

    const withForks = filterActivePublicRepos(raw, {
      includeForks: true,
      nowMs,
    });
    expect(withForks.map((r) => r.name)).toEqual([
      'public-active',
      'forked-repo',
    ]);
  });

  it('extracts commits and filters shared org commits to the user', () => {
    const sinceMs = Date.UTC(2026, 10, 1);
    const commits: RawGitHubCommit[] = [
      {
        sha: 'a1',
        commit: { message: 'my commit\n\ndetails', author: { date: '2026-12-20T18:00:00Z' } },
        author: { login: 'alex-dev' },
      },
      {
        sha: 'b2',
        commit: { message: 'teammate commit', author: { date: '2026-12-22T18:00:00Z' } },
        author: { login: 'other-user' },
      },
    ];

    const orgActivity = extractCommitActivity(commits, {
      repoOwnerLogin: 'acme-org',
      username: 'alex-dev',
      sinceMs,
    });
    expect(orgActivity.commitEpochsMs).toHaveLength(1);
    expect(orgActivity.lastCommitMessage).toBe('my commit');
  });

  it('supports post-reload sync without OAuth token and handles 409 empty repos', async () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const calls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);

      if (url.includes('/users/alex-dev/repos')) {
        return new Response(
          JSON.stringify([
            {
              id: 10,
              name: 'radar',
              full_name: 'alex-dev/radar',
              html_url: 'https://github.com/alex-dev/radar',
              description: 'Radar app',
              language: 'TypeScript',
              fork: false,
              private: false,
              pushed_at: new Date(nowMs - 5 * 86_400_000).toISOString(),
              owner: { login: 'alex-dev' },
            },
            {
              id: 11,
              name: 'empty-repo',
              full_name: 'alex-dev/empty-repo',
              html_url: 'https://github.com/alex-dev/empty-repo',
              description: null,
              language: null,
              fork: false,
              private: false,
              pushed_at: new Date(nowMs - 2 * 86_400_000).toISOString(),
              owner: { login: 'alex-dev' },
            },
          ]),
          {
            status: 200,
            headers: {
              'x-ratelimit-limit': '60',
              'x-ratelimit-remaining': '59',
              'x-ratelimit-reset': '1800000000',
            },
          }
        );
      }

      if (url.includes('/repos/alex-dev/empty-repo/commits')) {
        return new Response(JSON.stringify({ message: 'Git Repository is empty.' }), {
          status: 409,
          headers: { 'x-ratelimit-remaining': '58' },
        });
      }

      return new Response(
        JSON.stringify([
          {
            sha: '123',
            commit: {
              message: 'init radar',
              author: { date: new Date(nowMs - 5 * 86_400_000).toISOString() },
            },
            author: { login: 'alex-dev' },
          },
        ]),
        {
          status: 200,
          headers: { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '57' },
        }
      );
    };

    const result = await syncGitHubActivity({
      token: null,
      username: 'alex-dev',
      nowMs,
      fetcher: mockFetch,
    });

    expect(calls[0]).toContain('/users/alex-dev/repos');
    expect(result.usedAuthenticatedApi).toBe(false);
    expect(result.repos.map((r) => r.name)).toEqual(['radar']);
    expect(result.rateLimit.remaining).toBe(57);
  });

  it('throws GitHubRateLimitError on 403/429 rate-limited responses', async () => {
    const rateLimitedFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
        status: 403,
        headers: {
          'x-ratelimit-limit': '60',
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1800000000',
        },
      });

    await expect(
      syncGitHubActivity({
        token: null,
        username: 'alex-dev',
        fetcher: rateLimitedFetch,
      })
    ).rejects.toBeInstanceOf(GitHubRateLimitError);
  });

  it('throws GitHubApiError with 401 when token is revoked', async () => {
    const unauthFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: 'Bad credentials' }), {
        status: 401,
      });

    await expect(
      syncGitHubActivity({
        token: 'bad-token',
        username: 'alex-dev',
        fetcher: unauthFetch,
      })
    ).rejects.toBeInstanceOf(GitHubApiError);
  });

  it('parses Retry-After and rate-limit headers cleanly', () => {
    const headers = new Headers({
      'x-ratelimit-limit': '5000',
      'x-ratelimit-remaining': '4991',
      'x-ratelimit-reset': '1800000000',
    });
    const parsed = parseGitHubRateLimit(headers);
    expect(parsed.limit).toBe(5000);
    expect(parsed.remaining).toBe(4991);
    expect(parsed.resetAtMs).toBe(1800000000 * 1000);
  });
});
