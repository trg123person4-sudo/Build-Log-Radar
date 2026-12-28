import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import {
  formatFirestoreError,
  mapLogDoc,
  mapRepoDoc,
  mapUserDoc,
  truncateText,
} from '../src/lib/firestore';

describe('Firestore document mapping & safety helpers', () => {
  it('maps user profile documents with threshold clamping', () => {
    const mapped = mapUserDoc('uid_123', {
      githubUsername: 'alex-dev',
      displayName: 'Alex',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
      stallThresholdDays: 99,
      includeForks: true,
      lastSyncedAt: Timestamp.fromMillis(1_700_000_000_000),
    });

    expect(mapped.uid).toBe('uid_123');
    expect(mapped.githubUsername).toBe('alex-dev');
    expect(mapped.stallThresholdDays).toBe(14);
    expect(mapped.includeForks).toBe(true);
    expect(mapped.lastSyncedAtMs).toBe(1_700_000_000_000);
  });

  it('maps repo cache documents and filters invalid commit timestamps', () => {
    const mapped = mapRepoDoc('101', {
      repoId: '101',
      name: 'pulse-cli',
      fullName: 'alex-dev/pulse-cli',
      htmlUrl: 'https://github.com/alex-dev/pulse-cli',
      description: 'Probe',
      language: 'TypeScript',
      isFork: false,
      pushedAt: Timestamp.fromMillis(1_700_000_100_000),
      lastCommitAt: Timestamp.fromMillis(1_700_000_050_000),
      lastCommitMessage: 'init',
      commitEpochsMs: [1_700_000_050_000, 'bad-value', NaN],
    });

    expect(mapped).not.toBeNull();
    expect(mapped?.commitEpochsMs).toEqual([1_700_000_050_000]);
    expect(mapped?.lastCommitAtMs).toBe(1_700_000_050_000);
  });

  it('maps log documents and rejects invalid log kinds', () => {
    expect(mapLogDoc('bad', { kind: 'unknown' })).toBeNull();

    const mapped = mapLogDoc('stall_101_2026-12-20', {
      kind: 'stall',
      repoId: '101',
      repoName: 'pulse-cli',
      reason: 'bug',
      note: 'PTY bug',
      gapStartDay: '2026-12-20',
      gapEndDay: null,
      gapDays: 6,
      createdAt: Timestamp.fromMillis(1_700_000_200_000),
    });

    expect(mapped?.kind).toBe('stall');
    expect(mapped?.reason).toBe('bug');
    expect(mapped?.gapDays).toBe(6);
  });

  it('truncates long strings and translates permission-denied errors cleanly', () => {
    expect(truncateText('  hello world  ', 5)).toBe('hello');
    expect(formatFirestoreError({ code: 'permission-denied' })).toContain(
      'firestore.rules'
    );
  });
});
