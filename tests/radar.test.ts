import { describe, expect, it } from 'vitest';
import {
  addLocalDays,
  analyzeRepoTimeline,
  buildStallLogId,
  clampThresholdDays,
  computeDashboardStats,
  formatLocalDayKey,
  getLocalDayStartMs,
} from '../src/lib/radar';
import { createDemoDataset } from '../src/data/demoData';
import type { RadarLog, RepoActivity } from '../src/types/radar';

function makeRepo(
  todayStartMs: number,
  daysAgoCommits: Array<{ daysAgo: number; hour?: number }>,
  id = 'r1'
): RepoActivity {
  const epochs = daysAgoCommits
    .map(({ daysAgo, hour = 21 }) => addLocalDays(todayStartMs, -daysAgo) + hour * 3_600_000)
    .sort((a, b) => b - a);

  return {
    repoId: id,
    name: `repo-${id}`,
    fullName: `dev/repo-${id}`,
    htmlUrl: `https://github.com/dev/repo-${id}`,
    description: 'Sample repo',
    language: 'TypeScript',
    isFork: false,
    pushedAtMs: epochs[0] ?? todayStartMs,
    lastCommitAtMs: epochs[0] ?? null,
    lastCommitMessage: 'latest commit',
    commitEpochsMs: epochs,
  };
}

describe('radar core analysis', () => {
  const fixedNow = new Date(2026, 11, 28, 21, 0, 0).getTime();
  const todayStart = getLocalDayStartMs(fixedNow);

  it('flags a repo quiet for 4+ days as stalled and needing check-in', () => {
    const repo = makeRepo(todayStart, [
      { daysAgo: 8 },
      { daysAgo: 7 },
      { daysAgo: 4 },
    ]);

    const analysis = analyzeRepoTimeline(repo, [], 4, fixedNow);
    expect(analysis.status).toBe('stalled');
    expect(analysis.needsCheckIn).toBe(true);
    expect(analysis.daysSinceLastCommit).toBe(4);
    expect(analysis.trailingGap?.days).toBe(4);
    expect(analysis.trailingGap?.isOngoing).toBe(true);
    expect(analysis.bursts).toHaveLength(1);
  });

  it('does not flag a repo active within the threshold', () => {
    const repo = makeRepo(todayStart, [{ daysAgo: 6 }, { daysAgo: 3 }]);
    const analysis = analyzeRepoTimeline(repo, [], 4, fixedNow);

    expect(analysis.status).toBe('active');
    expect(analysis.needsCheckIn).toBe(false);
    expect(analysis.trailingGap).toBeNull();
  });

  it('recalculates gaps dynamically when threshold changes', () => {
    const repo = makeRepo(todayStart, [{ daysAgo: 10 }, { daysAgo: 5 }]);

    const at4Days = analyzeRepoTimeline(repo, [], 4, fixedNow);
    expect(at4Days.gaps).toHaveLength(2); // 4-day mid gap + 5-day trailing gap
    expect(at4Days.status).toBe('stalled');

    const at6Days = analyzeRepoTimeline(repo, [], 6, fixedNow);
    expect(at6Days.gaps).toHaveLength(0);
    expect(at6Days.status).toBe('active');
  });

  it('marks repo as done instead of stalled when trailing gap is logged as done', () => {
    const repo = makeRepo(todayStart, [{ daysAgo: 10 }, { daysAgo: 8 }]);
    const gapStartDay = formatLocalDayKey(addLocalDays(todayStart, -7));

    const logs: RadarLog[] = [
      {
        id: buildStallLogId(repo.repoId, gapStartDay),
        kind: 'stall',
        repoId: repo.repoId,
        repoName: repo.name,
        reason: 'done',
        note: 'Shipped v1',
        gapStartDay,
        gapEndDay: null,
        gapDays: 8,
        createdAtMs: todayStart,
      },
    ];

    const analysis = analyzeRepoTimeline(repo, logs, 4, fixedNow);
    expect(analysis.status).toBe('done');
    expect(analysis.needsCheckIn).toBe(false);
    expect(analysis.trailingGap?.log?.reason).toBe('done');
  });

  it('enforces >= 5 logs before unlocking pattern summaries', () => {
    const demo = createDemoDataset(fixedNow);
    // Demo dataset starts with 4 problem logs + 1 done + 1 win
    const initialStats = computeDashboardStats(demo.repos, demo.logs, 4, fixedNow);
    expect(initialStats.totalProblemLogs).toBe(4);
    expect(initialStats.hasEnoughForPatterns).toBe(false);
    expect(initialStats.logsNeededForPatterns).toBe(1);

    const fifthLog: RadarLog = {
      id: 'extra-1',
      kind: 'blocker',
      repoId: '101',
      repoName: 'pulse-cli',
      reason: 'bug',
      note: 'Retry flake',
      gapStartDay: null,
      gapEndDay: null,
      gapDays: null,
      createdAtMs: fixedNow,
    };

    const unlockedStats = computeDashboardStats(
      demo.repos,
      [fifthLog, ...demo.logs],
      4,
      fixedNow
    );
    expect(unlockedStats.totalProblemLogs).toBe(5);
    expect(unlockedStats.hasEnoughForPatterns).toBe(true);
    expect(unlockedStats.topBlockers[0]?.reason).toBe('bug');
    expect(unlockedStats.topBlockers[0]?.count).toBe(2);
  });

  it('aggregates commit hours in local time and blocks peak claims under 5 commits', () => {
    const sparseRepo = makeRepo(todayStart, [
      { daysAgo: 2, hour: 22 },
      { daysAgo: 1, hour: 22 },
    ]);
    const sparseStats = computeDashboardStats([sparseRepo], [], 4, fixedNow);
    expect(sparseStats.totalCommitsAnalyzed).toBe(2);
    expect(sparseStats.hasEnoughCommitsForHours).toBe(false);
    expect(sparseStats.peakHoursRange).toBeNull();
    expect(sparseStats.commitHours[22].count).toBe(2);

    const activeRepo = makeRepo(todayStart, [
      { daysAgo: 5, hour: 20 },
      { daysAgo: 4, hour: 21 },
      { daysAgo: 3, hour: 21 },
      { daysAgo: 2, hour: 22 },
      { daysAgo: 1, hour: 21 },
    ]);
    const activeStats = computeDashboardStats([activeRepo], [], 4, fixedNow);
    expect(activeStats.totalCommitsAnalyzed).toBe(5);
    expect(activeStats.hasEnoughCommitsForHours).toBe(true);
    expect(activeStats.peakHoursRange).toBe('8:00 PM–11:00 PM');
  });

  it('clamps threshold days within safe bounds', () => {
    expect(clampThresholdDays(1)).toBe(2);
    expect(clampThresholdDays(99)).toBe(14);
    expect(clampThresholdDays(NaN)).toBe(4);
  });

  it('handles 5+ untagged blocker notes without throwing or inventing ranked reasons', () => {
    const untaggedLogs: RadarLog[] = Array.from({ length: 5 }, (_, idx) => ({
      id: `b_${idx}`,
      kind: 'blocker',
      repoId: null,
      repoName: null,
      reason: null,
      note: `Blocker ${idx}`,
      gapStartDay: null,
      gapEndDay: null,
      gapDays: null,
      createdAtMs: fixedNow - idx * 60_000,
    }));

    const stats = computeDashboardStats([], untaggedLogs, 4, fixedNow);
    expect(stats.totalProblemLogs).toBe(5);
    expect(stats.hasEnoughForPatterns).toBe(true);
    expect(stats.topBlockers).toEqual([]);
  });
});
