import type { RadarLog, RepoActivity } from '../types/radar';
import { addLocalDays, buildStallLogId, formatLocalDayKey, getLocalDayStartMs } from '../lib/radar';

function makeCommits(
  todayStartMs: number,
  specs: Array<{ daysAgo: number; hours: number[] }>
): number[] {
  const epochs: number[] = [];
  for (const spec of specs) {
    const dayMs = addLocalDays(todayStartMs, -spec.daysAgo);
    for (const h of spec.hours) {
      epochs.push(dayMs + h * 3_600_000 + 20 * 60_000);
    }
  }
  return epochs.sort((a, b) => b - a);
}

export interface DemoDataset {
  repos: RepoActivity[];
  logs: RadarLog[];
  username: string;
}

export function createDemoDataset(nowMs: number = Date.now()): DemoDataset {
  const todayStart = getLocalDayStartMs(nowMs);

  const pulseCommits = makeCommits(todayStart, [
    { daysAgo: 44, hours: [20, 21] },
    { daysAgo: 43, hours: [19, 21, 22] },
    { daysAgo: 42, hours: [21] },
    { daysAgo: 40, hours: [20, 22] },
    // 6-day gap: daysAgo 39..34 -> gapStartDay = daysAgo 39
    { daysAgo: 33, hours: [21, 22] },
    { daysAgo: 32, hours: [20] },
    { daysAgo: 30, hours: [21, 23] },
    { daysAgo: 28, hours: [20, 21] },
    // 10-day gap: daysAgo 27..18 -> gapStartDay = daysAgo 27
    { daysAgo: 17, hours: [19, 20] },
    { daysAgo: 16, hours: [21, 22] },
    { daysAgo: 14, hours: [20] },
    { daysAgo: 12, hours: [21, 22] },
    { daysAgo: 10, hours: [20] },
    { daysAgo: 8, hours: [21, 22] },
    { daysAgo: 6, hours: [20, 22] },
    // Trailing quiet for 6 days (daysAgo 5..0) -> unanswered stall!
  ]);

  const shaderCommits = makeCommits(todayStart, [
    { daysAgo: 52, hours: [22, 23] },
    { daysAgo: 51, hours: [21] },
    { daysAgo: 49, hours: [22, 23] },
    { daysAgo: 48, hours: [21] },
    // 8-day gap: daysAgo 47..40
    { daysAgo: 39, hours: [20, 22] },
    { daysAgo: 38, hours: [21] },
    { daysAgo: 36, hours: [22] },
    // 14-day gap: daysAgo 35..22
    { daysAgo: 21, hours: [21, 23] },
    { daysAgo: 19, hours: [22] },
    { daysAgo: 17, hours: [20, 21] },
    { daysAgo: 15, hours: [21] },
    { daysAgo: 12, hours: [22] },
    // Trailing quiet for 12 days -> unanswered stall!
  ]);

  const invoiceCommits = makeCommits(todayStart, [
    { daysAgo: 38, hours: [9, 10] },
    { daysAgo: 37, hours: [20, 21] },
    { daysAgo: 35, hours: [21] },
    // 7-day gap: daysAgo 34..28
    { daysAgo: 27, hours: [20, 21] },
    { daysAgo: 25, hours: [21] },
    { daysAgo: 23, hours: [20, 22] },
    { daysAgo: 20, hours: [21] },
    // 9-day gap: daysAgo 19..11
    { daysAgo: 10, hours: [20, 21, 22] },
    { daysAgo: 9, hours: [21] },
    { daysAgo: 6, hours: [20] },
    { daysAgo: 4, hours: [21, 22] },
    { daysAgo: 2, hours: [20, 21] },
    { daysAgo: 1, hours: [21] },
  ]);

  const dotfilesCommits = makeCommits(todayStart, [
    { daysAgo: 49, hours: [11, 14] },
    { daysAgo: 48, hours: [15] },
    { daysAgo: 46, hours: [13, 16] },
    { daysAgo: 45, hours: [14] },
    { daysAgo: 43, hours: [20] },
    { daysAgo: 19, hours: [19, 20] },
    { daysAgo: 18, hours: [21] },
    // Trailing quiet 18 days -> marked Done
  ]);

  const noteSyncCommits = makeCommits(todayStart, [
    { daysAgo: 32, hours: [21, 22] },
    { daysAgo: 30, hours: [20] },
    { daysAgo: 28, hours: [21, 22] },
    { daysAgo: 26, hours: [22] },
    { daysAgo: 24, hours: [21] },
    // Trailing quiet 24 days -> answered Waiting
  ]);

  const repos: RepoActivity[] = [
    {
      repoId: '101',
      name: 'pulse-cli',
      fullName: 'alex-dev/pulse-cli',
      htmlUrl: 'https://github.com/alex-dev/pulse-cli',
      description: 'Terminal latency & uptime probe with SQLite history.',
      language: 'TypeScript',
      isFork: false,
      pushedAtMs: pulseCommits[0],
      lastCommitAtMs: pulseCommits[0],
      lastCommitMessage: 'refactor session cache before Windows PTY fix',
      commitEpochsMs: pulseCommits,
    },
    {
      repoId: '102',
      name: 'shader-sketchbook',
      fullName: 'alex-dev/shader-sketchbook',
      htmlUrl: 'https://github.com/alex-dev/shader-sketchbook',
      description: 'WebGPU fragment shader playground and noise experiments.',
      language: 'GLSL',
      isFork: false,
      pushedAtMs: shaderCommits[0],
      lastCommitAtMs: shaderCommits[0],
      lastCommitMessage: 'wip raymarch soft shadow pass',
      commitEpochsMs: shaderCommits,
    },
    {
      repoId: '103',
      name: 'invoice-snap',
      fullName: 'alex-dev/invoice-snap',
      htmlUrl: 'https://github.com/alex-dev/invoice-snap',
      description: 'Minimalist markdown-to-PDF invoice generator for freelancers.',
      language: 'TypeScript',
      isFork: false,
      pushedAtMs: invoiceCommits[0],
      lastCommitAtMs: invoiceCommits[0],
      lastCommitMessage: 'fix currency rounding on line-item discounts',
      commitEpochsMs: invoiceCommits,
    },
    {
      repoId: '104',
      name: 'dotfiles-nvim',
      fullName: 'alex-dev/dotfiles-nvim',
      htmlUrl: 'https://github.com/alex-dev/dotfiles-nvim',
      description: 'Neovim Lua config and tmux session scripts.',
      language: 'Lua',
      isFork: false,
      pushedAtMs: dotfilesCommits[0],
      lastCommitAtMs: dotfilesCommits[0],
      lastCommitMessage: 'lock lazy.nvim plugin versions',
      commitEpochsMs: dotfilesCommits,
    },
    {
      repoId: '105',
      name: 'note-sync-rs',
      fullName: 'alex-dev/note-sync-rs',
      htmlUrl: 'https://github.com/alex-dev/note-sync-rs',
      description: 'Local-first encrypted markdown sync daemon in Rust.',
      language: 'Rust',
      isFork: false,
      pushedAtMs: noteSyncCommits[0],
      lastCommitAtMs: noteSyncCommits[0],
      lastCommitMessage: 'pin sqlite-wasm draft branch',
      commitEpochsMs: noteSyncCommits,
    },
  ];

  // Start with 4 problem logs + 1 Done + 1 Win so the user sees the <5 logs guard
  // right away, and answering 1 quiet repo unlocks the 5-log pattern threshold!
  const pulseGap1Start = formatLocalDayKey(addLocalDays(todayStart, -39));
  const pulseGap1End = formatLocalDayKey(addLocalDays(todayStart, -34));

  const shaderGap1Start = formatLocalDayKey(addLocalDays(todayStart, -47));
  const shaderGap1End = formatLocalDayKey(addLocalDays(todayStart, -40));

  const invoiceGap2Start = formatLocalDayKey(addLocalDays(todayStart, -19));
  const invoiceGap2End = formatLocalDayKey(addLocalDays(todayStart, -11));

  const dotfilesDoneStart = formatLocalDayKey(addLocalDays(todayStart, -17));
  const noteSyncWaitStart = formatLocalDayKey(addLocalDays(todayStart, -23));

  const logs: RadarLog[] = [
    {
      id: buildStallLogId('101', pulseGap1Start),
      kind: 'stall',
      repoId: '101',
      repoName: 'pulse-cli',
      reason: 'bug',
      note: 'Windows ConPTY hung on exit; took two weekends to isolate.',
      gapStartDay: pulseGap1Start,
      gapEndDay: pulseGap1End,
      gapDays: 6,
      createdAtMs: addLocalDays(todayStart, -34),
    },
    {
      id: buildStallLogId('102', shaderGap1Start),
      kind: 'stall',
      repoId: '102',
      repoName: 'shader-sketchbook',
      reason: 'no_time',
      note: 'Sprint deadline at day job ate all evenings.',
      gapStartDay: shaderGap1Start,
      gapEndDay: shaderGap1End,
      gapDays: 8,
      createdAtMs: addLocalDays(todayStart, -40),
    },
    {
      id: buildStallLogId('103', invoiceGap2Start),
      kind: 'stall',
      repoId: '103',
      repoName: 'invoice-snap',
      reason: 'unclear_next_step',
      note: 'Unsure whether to generate PDF in browser or serverless.',
      gapStartDay: invoiceGap2Start,
      gapEndDay: invoiceGap2End,
      gapDays: 9,
      createdAtMs: addLocalDays(todayStart, -11),
    },
    {
      id: buildStallLogId('105', noteSyncWaitStart),
      kind: 'stall',
      repoId: '105',
      repoName: 'note-sync-rs',
      reason: 'waiting',
      note: 'Waiting on upstream sqlite-wasm OPFS lock fix.',
      gapStartDay: noteSyncWaitStart,
      gapEndDay: null,
      gapDays: 24,
      createdAtMs: addLocalDays(todayStart, -18),
    },
    {
      id: buildStallLogId('104', dotfilesDoneStart),
      kind: 'stall',
      repoId: '104',
      repoName: 'dotfiles-nvim',
      reason: 'done',
      note: 'Setup feels solid; only touching again if a plugin breaks.',
      gapStartDay: dotfilesDoneStart,
      gapEndDay: null,
      gapDays: 18,
      createdAtMs: addLocalDays(todayStart, -14),
    },
    {
      id: 'demo-win-1',
      kind: 'win',
      repoId: '103',
      repoName: 'invoice-snap',
      reason: null,
      note: 'Chose client-side print CSS for PDF export and shipped v0.2.',
      gapStartDay: null,
      gapEndDay: null,
      gapDays: null,
      createdAtMs: addLocalDays(todayStart, -2),
    },
  ];

  return {
    repos,
    logs,
    username: 'alex-dev',
  };
}
