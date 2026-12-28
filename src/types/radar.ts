export type StallReason =
  | 'bug'
  | 'bored'
  | 'unclear_next_step'
  | 'waiting'
  | 'no_time'
  | 'done';

export type LogKind = 'stall' | 'blocker' | 'win';

export interface ReasonMeta {
  id: StallReason;
  label: string;
  shortLabel: string;
  tone: 'rose' | 'violet' | 'amber' | 'sky' | 'slate' | 'emerald';
}

export interface RepoActivity {
  repoId: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  description: string;
  language: string | null;
  isFork: boolean;
  pushedAtMs: number;
  lastCommitAtMs: number | null;
  lastCommitMessage: string | null;
  commitEpochsMs: number[];
}

export interface RadarLog {
  id: string;
  kind: LogKind;
  repoId: string | null;
  repoName: string | null;
  reason: StallReason | null;
  note: string;
  gapStartDay: string | null;
  gapEndDay: string | null;
  gapDays: number | null;
  createdAtMs: number;
}

export interface TimelineDay {
  dayKey: string;
  label: string;
  commitCount: number;
  inBurst: boolean;
  inGap: boolean;
}

export interface TimelineGap {
  id: string;
  startDayKey: string;
  endDayKey: string;
  startIndex: number;
  endIndex: number;
  days: number;
  isOngoing: boolean;
  log: RadarLog | null;
}

export interface TimelineBurst {
  startDayKey: string;
  endDayKey: string;
  startIndex: number;
  endIndex: number;
  commitCount: number;
  activeDays: number;
}

export type ProjectStatus = 'active' | 'stalled' | 'done';

export interface ProjectTimelineAnalysis {
  repo: RepoActivity;
  days: TimelineDay[];
  bursts: TimelineBurst[];
  gaps: TimelineGap[];
  trailingGap: TimelineGap | null;
  daysSinceLastCommit: number | null;
  totalCommitsInWindow: number;
  status: ProjectStatus;
  needsCheckIn: boolean;
}

export interface BlockerCountSummary {
  reason: StallReason;
  label: string;
  count: number;
  examples: Array<{
    logId: string;
    repoName: string | null;
    note: string;
    createdAtMs: number;
  }>;
}

export interface HourBucket {
  hour: number;
  label: string;
  count: number;
}

export interface DashboardStats {
  totalProblemLogs: number;
  totalWins: number;
  hasEnoughForPatterns: boolean;
  logsNeededForPatterns: number;
  topBlockers: BlockerCountSummary[];
  stalledRepos: ProjectTimelineAnalysis[];
  activeRepos: ProjectTimelineAnalysis[];
  doneRepos: ProjectTimelineAnalysis[];
  commitHours: HourBucket[];
  totalCommitsAnalyzed: number;
  hasEnoughCommitsForHours: boolean;
  peakHoursRange: string | null;
}

export interface WeeklySummaryRecord {
  weekKey: string;
  sentences: [string, string, string];
  logCountUsed: number;
  repoCountUsed: number;
  model: string;
  generatedAtMs: number;
}
