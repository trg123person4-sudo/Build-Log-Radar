import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Cloud,
  GitBranch,
  KeyRound,
  Loader2,
  LogOut,
  Minus,
  Plus,
  Radar,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { CommitHoursChart } from './components/CommitHoursChart';
import { ProjectTimeline } from './components/ProjectTimeline';
import { QuickLogModal } from './components/QuickLogModal';
import { RepoStallCard } from './components/RepoStallCard';
import { TopBlockersCard } from './components/TopBlockersCard';
import { WeeklySummaryCard } from './components/WeeklySummaryCard';
import { createDemoDataset } from './data/demoData';
import {
  formatFirebaseAuthError,
  isFirebaseConfigured,
  reconnectGitHub,
  signInWithGitHub,
  signOutFirebase,
  subscribeAuthState,
} from './lib/firebase';
import {
  deleteRadarLogFromFirestore,
  formatFirestoreError,
  loadFirestoreWorkspace,
  loadWeeklySummaryFromFirestore,
  saveRadarLogToFirestore,
  saveSyncedReposToFirestore,
  saveWeeklySummaryToFirestore,
  updateUserPreferences,
  upsertUserProfile,
} from './lib/firestore';
import {
  GitHubApiError,
  GitHubRateLimitError,
  syncGitHubActivity,
  type GitHubRateLimitInfo,
} from './lib/github';
import { loadLocalWorkspace, saveLocalWorkspace } from './lib/localCache';
import {
  buildWeeklySummaryPayload,
  getLocalWeekKey,
} from './lib/summaryShared';
import { requestWeeklySummary } from './lib/summaryApi';
import {
  analyzeRepoTimeline,
  buildStallLogId,
  clampThresholdDays,
  computeDashboardStats,
  DEFAULT_THRESHOLD_DAYS,
  formatLocalDayKey,
  formatShortDate,
  MAX_THRESHOLD_DAYS,
  MIN_THRESHOLD_DAYS,
  REASON_MAP,
} from './lib/radar';
import { TONE_CLASSES } from './lib/reasonStyles';
import type {
  LogKind,
  ProjectStatus,
  ProjectTimelineAnalysis,
  RadarLog,
  RepoActivity,
  StallReason,
  TimelineGap,
  WeeklySummaryRecord,
} from './types/radar';

type AppTab = 'radar' | 'timelines' | 'dashboard';
type TimelineFilter = 'all' | ProjectStatus;
type LogFilter = 'all' | LogKind;

function formatTimeAgo(epochMs: number | null): string {
  if (!epochMs) return 'Not synced yet';
  const diffMins = Math.floor((Date.now() - epochMs) / 60_000);
  if (diffMins < 1) return 'Synced just now';
  if (diffMins < 60) return `Synced ${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Synced ${diffHours}h ago`;
  return `Synced ${Math.floor(diffHours / 24)}d ago`;
}

export function App() {
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [githubToken, setGithubToken] = useState<string | null>(null);
  const [inDemo, setInDemo] = useState(false);

  const [authLoading, setAuthLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('radar');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [thresholdDays, setThresholdDays] = useState(DEFAULT_THRESHOLD_DAYS);
  const [includeForks, setIncludeForks] = useState(false);

  const [repos, setRepos] = useState<RepoActivity[]>([]);
  const [logs, setLogs] = useState<RadarLog[]>([]);
  const [username, setUsername] = useState<string>('demo');
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);

  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [firestoreSaving, setFirestoreSaving] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [weeklySummary, setWeeklySummary] = useState<WeeklySummaryRecord | null>(
    null
  );
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [syncLoading, setSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);
  const [rateLimitInfo, setRateLimitInfo] = useState<GitHubRateLimitInfo | null>(
    null
  );
  const [truncatedNotice, setTruncatedNotice] = useState<string | null>(null);

  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    undoLogId?: string;
  } | null>(null);

  const syncInFlightRef = useRef(false);

  // Restore Firebase Auth + Firestore workspace on mount/reload
  useEffect(() => {
    const unsubscribe = subscribeAuthState((user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) return;

      setInDemo(false);
      const cached = loadLocalWorkspace(user.uid);
      if (cached) {
        if (!syncInFlightRef.current) {
          setRepos(cached.repos);
          setUsername(cached.githubUsername ?? user.displayName ?? 'github-user');
          setThresholdDays(clampThresholdDays(cached.thresholdDays));
          setIncludeForks(cached.includeForks);
          setLastSyncedAtMs(cached.lastSyncedAtMs);
        }
        setLogs(cached.logs);
      } else if (!syncInFlightRef.current) {
        setRepos([]);
        setLogs([]);
        setUsername(user.displayName ?? 'github-user');
        setLastSyncedAtMs(null);
      }

      setFirestoreLoading(true);
      setFirestoreError(null);
      const currentWeekKey = getLocalWeekKey();
      void Promise.all([
        loadFirestoreWorkspace(user.uid),
        loadWeeklySummaryFromFirestore(user.uid, currentWeekKey).catch(() => null),
      ])
        .then(([remote, savedSummary]) => {
          setLogs(remote.logs);
          setWeeklySummary(savedSummary);
          if (!syncInFlightRef.current) {
            if (remote.profile) {
              if (remote.profile.githubUsername) {
                setUsername(remote.profile.githubUsername);
              }
              setThresholdDays(clampThresholdDays(remote.profile.stallThresholdDays));
              setIncludeForks(remote.profile.includeForks);
              if (remote.profile.lastSyncedAtMs !== null) {
                setLastSyncedAtMs(remote.profile.lastSyncedAtMs);
              }
            }
            if (remote.repos.length > 0) {
              setRepos(remote.repos);
            }
          }
        })
        .catch((err) => {
          setFirestoreError(formatFirestoreError(err));
        })
        .finally(() => {
          setFirestoreLoading(false);
        });
    });

    return unsubscribe;
  }, []);

  // Keep lightweight local offline cache in sync when signed in
  useEffect(() => {
    if (!firebaseUser || inDemo) return;
    saveLocalWorkspace(firebaseUser.uid, {
      githubUsername: username || null,
      repos,
      logs,
      thresholdDays,
      includeForks,
      lastSyncedAtMs,
    });
  }, [
    firebaseUser,
    inDemo,
    username,
    repos,
    logs,
    thresholdDays,
    includeForks,
    lastSyncedAtMs,
  ]);

  const runGitHubSync = useCallback(
    async (options: {
      user: User | null;
      token: string | null;
      usernameHint: string | null;
      forksFlag: boolean;
      thresholdValue: number;
    }) => {
      syncInFlightRef.current = true;
      setSyncLoading(true);
      setSyncError(null);
      setRateLimitError(null);
      setTruncatedNotice(null);

      try {
        const result = await syncGitHubActivity({
          token: options.token,
          username: options.usernameHint,
          includeForks: options.forksFlag,
        });

        const syncedAtMs = Date.now();
        setRepos(result.repos);
        if (result.username) {
          setUsername(result.username);
        }
        setRateLimitInfo(result.rateLimit);
        setLastSyncedAtMs(syncedAtMs);

        if (result.truncatedRepoCount > 0) {
          setTruncatedNotice(
            `Showing your 20 most recently pushed active repos (${result.truncatedRepoCount} older repos skipped to protect rate limits).`
          );
        }

        if (options.user) {
          setFirestoreSaving(true);
          try {
            await Promise.all([
              upsertUserProfile(options.user.uid, {
                githubUsername: result.username || options.usernameHint || '',
                displayName: options.user.displayName ?? '',
                avatarUrl: options.user.photoURL ?? '',
                stallThresholdDays: options.thresholdValue,
                includeForks: options.forksFlag,
                lastSyncedAtMs: syncedAtMs,
              }),
              saveSyncedReposToFirestore(options.user.uid, result.repos),
            ]);
            setFirestoreError(null);
          } catch (fsErr) {
            setFirestoreError(formatFirestoreError(fsErr));
          } finally {
            setFirestoreSaving(false);
          }
        }
      } catch (err) {
        if (err instanceof GitHubRateLimitError) {
          setRateLimitError(err.message);
          setRateLimitInfo(err.rateLimit);
        } else if (err instanceof GitHubApiError) {
          if (err.status === 401) {
            setGithubToken(null);
          }
          setSyncError(err.message);
        } else {
          setSyncError(
            err instanceof Error
              ? err.message
              : 'Failed to load GitHub repositories.'
          );
        }
      } finally {
        syncInFlightRef.current = false;
        setSyncLoading(false);
      }
    },
    []
  );

  const enterDemoMode = () => {
    const sample = createDemoDataset();
    setRepos(sample.repos);
    setLogs(sample.logs);
    setUsername(sample.username);
    setThresholdDays(DEFAULT_THRESHOLD_DAYS);
    setIncludeForks(false);
    setLastSyncedAtMs(Date.now());
    setActiveTab('radar');
    setTimelineFilter('all');
    setLogFilter('all');
    setAuthNotice(null);
    setSyncError(null);
    setRateLimitError(null);
    setFirestoreError(null);
    setWeeklySummary(null);
    setSummaryError(null);
    setInDemo(true);
    setToast(null);
  };

  const resetDemo = () => {
    enterDemoMode();
    setToast({ message: 'Demo data reset to starting state.' });
  };

  const handleGitHubSignIn = async () => {
    if (!isFirebaseConfigured) {
      setAuthNotice(
        'Firebase config is missing. Copy build-log-radar/.env.example to .env.local and add your VITE_FIREBASE_* keys, or click "Try demo".'
      );
      return;
    }

    setAuthLoading(true);
    setAuthNotice(null);
    setFirestoreError(null);
    syncInFlightRef.current = true;

    try {
      const session = await signInWithGitHub();
      setGithubToken(session.githubAccessToken);
      if (session.githubUsername) {
        setUsername(session.githubUsername);
      }
      setInDemo(false);
      setActiveTab('radar');
      await runGitHubSync({
        user: session.user,
        token: session.githubAccessToken,
        usernameHint: session.githubUsername,
        forksFlag: includeForks,
        thresholdValue: thresholdDays,
      });
    } catch (err) {
      syncInFlightRef.current = false;
      setAuthNotice(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleReconnectGitHub = async () => {
    setAuthLoading(true);
    setSyncError(null);
    setRateLimitError(null);
    try {
      const session = await reconnectGitHub();
      setGithubToken(session.githubAccessToken);
      const nextUsername = session.githubUsername ?? username;
      if (session.githubUsername) {
        setUsername(session.githubUsername);
      }
      await runGitHubSync({
        user: session.user,
        token: session.githubAccessToken,
        usernameHint: nextUsername,
        forksFlag: includeForks,
        thresholdValue: thresholdDays,
      });
      setToast({ message: 'GitHub token refreshed (5,000 req/hr active).' });
    } catch (err) {
      setSyncError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    setGithubToken(null);
    setRepos([]);
    setLogs([]);
    setLastSyncedAtMs(null);
    setSyncError(null);
    setRateLimitError(null);
    setRateLimitInfo(null);
    setFirestoreError(null);
    setWeeklySummary(null);
    setSummaryError(null);
    setToast(null);
  };

  const handleThresholdChange = (nextRaw: number) => {
    const next = clampThresholdDays(nextRaw);
    setThresholdDays(next);
    if (firebaseUser && !inDemo) {
      void updateUserPreferences(firebaseUser.uid, {
        githubUsername: username,
        displayName: firebaseUser.displayName ?? '',
        avatarUrl: firebaseUser.photoURL ?? '',
        stallThresholdDays: next,
      }).catch((err) => {
        setFirestoreError(formatFirestoreError(err));
      });
    }
  };

  const nowMs = Date.now();
  const weekKey = getLocalWeekKey(nowMs);

  const analyses = useMemo(() => {
    return repos
      .map((repo) => analyzeRepoTimeline(repo, logs, thresholdDays, nowMs))
      .sort(
        (a, b) =>
          (a.daysSinceLastCommit ?? 999) - (b.daysSinceLastCommit ?? 999)
      );
  }, [repos, logs, thresholdDays, nowMs]);

  const unansweredStalls = useMemo(
    () => analyses.filter((a) => a.needsCheckIn),
    [analyses]
  );

  const dashboardStats = useMemo(
    () => computeDashboardStats(repos, logs, thresholdDays, nowMs),
    [repos, logs, thresholdDays, nowMs]
  );

  const filteredTimelines = useMemo(() => {
    if (timelineFilter === 'all') return analyses;
    return analyses.filter((a) => a.status === timelineFilter);
  }, [analyses, timelineFilter]);

  const filteredLogs = useMemo(() => {
    const sorted = [...logs].sort((a, b) => b.createdAtMs - a.createdAtMs);
    if (logFilter === 'all') return sorted;
    return sorted.filter((l) => l.kind === logFilter);
  }, [logs, logFilter]);

  const isAuthenticatedMode = Boolean(firebaseUser) && !inDemo;

  const upsertGapLog = async (
    analysis: ProjectTimelineAnalysis,
    gap: TimelineGap,
    reason: StallReason,
    note: string
  ) => {
    const id = buildStallLogId(analysis.repo.repoId, gap.startDayKey);
    const nextLog: RadarLog = {
      id,
      kind: 'stall',
      repoId: analysis.repo.repoId,
      repoName: analysis.repo.name,
      reason,
      note,
      gapStartDay: gap.startDayKey,
      gapEndDay: gap.isOngoing ? null : gap.endDayKey,
      gapDays: gap.days,
      createdAtMs: Date.now(),
    };

    const previousLogs = logs;
    setLogs((prev) => [nextLog, ...prev.filter((item) => item.id !== id)]);
    setToast({
      message: `Saved ${analysis.repo.name}: ${REASON_MAP[reason].label}`,
      undoLogId: id,
    });

    if (isAuthenticatedMode && firebaseUser) {
      setFirestoreSaving(true);
      try {
        await saveRadarLogToFirestore(firebaseUser.uid, nextLog);
        setFirestoreError(null);
      } catch (err) {
        setLogs(previousLogs);
        setToast(null);
        setFirestoreError(formatFirestoreError(err));
      } finally {
        setFirestoreSaving(false);
      }
    }
  };

  const handleRadarAnswer = (
    analysis: ProjectTimelineAnalysis,
    reason: StallReason,
    note: string
  ) => {
    if (!analysis.trailingGap) return;
    void upsertGapLog(analysis, analysis.trailingGap, reason, note);
  };

  const handleQuickLogSubmit = async (payload: {
    kind: Exclude<LogKind, 'stall'>;
    repoId: string | null;
    repoName: string | null;
    reason: StallReason | null;
    note: string;
  }) => {
    const id = `quick_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nextLog: RadarLog = {
      id,
      kind: payload.kind,
      repoId: payload.repoId,
      repoName: payload.repoName,
      reason: payload.reason,
      note: payload.note,
      gapStartDay: null,
      gapEndDay: null,
      gapDays: null,
      createdAtMs: Date.now(),
    };

    const previousLogs = logs;
    setLogs((prev) => [nextLog, ...prev]);
    setToast({
      message:
        payload.kind === 'win'
          ? 'Logged win!'
          : `Logged blocker${
              payload.reason ? ` (${REASON_MAP[payload.reason].label})` : ''
            }.`,
      undoLogId: id,
    });

    if (isAuthenticatedMode && firebaseUser) {
      setFirestoreSaving(true);
      try {
        await saveRadarLogToFirestore(firebaseUser.uid, nextLog);
        setFirestoreError(null);
      } catch (err) {
        setLogs(previousLogs);
        setToast(null);
        setFirestoreError(formatFirestoreError(err));
      } finally {
        setFirestoreSaving(false);
      }
    }
  };

  const handleDeleteLog = async (logId: string) => {
    const previousLogs = logs;
    setLogs((prev) => prev.filter((item) => item.id !== logId));
    setToast({ message: 'Removed log entry.' });

    if (isAuthenticatedMode && firebaseUser) {
      setFirestoreSaving(true);
      try {
        await deleteRadarLogFromFirestore(firebaseUser.uid, logId);
        setFirestoreError(null);
      } catch (err) {
        setLogs(previousLogs);
        setToast(null);
        setFirestoreError(formatFirestoreError(err));
      } finally {
        setFirestoreSaving(false);
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen radar-bg flex items-center justify-center px-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-[#26303d] bg-[#161b22] px-4 py-3 text-xs text-[#c9d1d9]">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  if (!inDemo && !isAuthenticatedMode) {
    return (
      <AuthGate
        onTryDemo={enterDemoMode}
        onGitHubClick={handleGitHubSignIn}
        authNotice={authNotice}
        authLoading={authLoading}
        firebaseReady={isFirebaseConfigured}
      />
    );
  }

  return (
    <div className="min-h-screen radar-bg pb-24 sm:pb-10">
      {/* Mode / Session Status Banner */}
      {inDemo ? (
        <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>
                <strong>Demo mode</strong> · Sample 60d activity for{' '}
                <span className="font-mono">@{username}</span>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetDemo}
                className="inline-flex items-center gap-1 font-medium text-amber-200 underline-offset-2 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => setInDemo(false)}
                className="text-amber-300/80 hover:text-amber-100"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="border-b border-[#222a35] bg-[#161b22]/85 px-4 py-2 text-xs text-[#9da7b3]">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-medium text-[#e6edf3]">
                @{username}
              </span>
              <span className="text-[#48566a]">·</span>
              <span>{formatTimeAgo(lastSyncedAtMs)}</span>
              <span className="text-[#48566a]">·</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300/90">
                <Cloud className="h-3 w-3" />
                {firestoreSaving
                  ? 'Saving...'
                  : firestoreLoading
                    ? 'Loading logs...'
                    : 'Firestore synced'}
              </span>
              {rateLimitInfo?.remaining !== null && rateLimitInfo && (
                <>
                  <span className="text-[#48566a]">·</span>
                  <span className="font-mono text-[11px] text-[#8b949e]">
                    {rateLimitInfo.remaining}/{rateLimitInfo.limit ?? '?'} API left
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!githubToken && (
                <button
                  type="button"
                  onClick={handleReconnectGitHub}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 hover:border-amber-400"
                >
                  <KeyRound className="h-3 w-3" />
                  Reconnect GitHub
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  void runGitHubSync({
                    user: firebaseUser,
                    token: githubToken,
                    usernameHint: username,
                    forksFlag: includeForks,
                    thresholdValue: thresholdDays,
                  })
                }
                disabled={syncLoading}
                className="inline-flex items-center gap-1 rounded-lg border border-[#26303d] bg-[#0d1117] px-2.5 py-1 text-[11px] font-medium text-[#e6edf3] hover:border-[#48566a] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${syncLoading ? 'animate-spin' : ''}`}
                />
                {syncLoading ? 'Syncing...' : 'Sync'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#8b949e] hover:text-[#e6edf3]"
              >
                <LogOut className="h-3 w-3" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#26303d] bg-[#0d1117]/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Radar className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-[#e6edf3]">
              Build-Log Radar
            </span>
          </div>

          {/* Desktop Tabs */}
          <nav
            aria-label="Primary views"
            className="hidden items-center gap-1 rounded-xl border border-[#26303d] bg-[#161b22] p-1 sm:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('radar')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'radar'
                  ? 'bg-[#26303d] text-[#e6edf3]'
                  : 'text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              <Radar className="h-3.5 w-3.5" />
              Radar
              {unansweredStalls.length > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.2 font-mono text-[10px] font-bold text-[#0d1117]">
                  {unansweredStalls.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('timelines')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'timelines'
                  ? 'bg-[#26303d] text-[#e6edf3]'
                  : 'text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Timelines
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'dashboard'
                  ? 'bg-[#26303d] text-[#e6edf3]'
                  : 'text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Dashboard
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setQuickLogOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#0d1117] transition hover:bg-amber-300 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Log
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl px-4 pt-5">
        {isAuthenticatedMode && !githubToken && !rateLimitError && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#26303d] bg-[#161b22] px-3.5 py-2.5 text-xs text-[#9da7b3]">
            <span>
              Page reloaded — Firebase does not persist your GitHub token, so sync uses public API (60 req/hr) unless reconnected.
            </span>
            <button
              type="button"
              onClick={handleReconnectGitHub}
              className="font-medium text-amber-300 hover:underline"
            >
              Refresh token
            </button>
          </div>
        )}

        {firestoreError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span>{firestoreError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFirestoreError(null)}
              className="text-rose-200/80 hover:text-rose-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {rateLimitError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{rateLimitError}</span>
            </div>
            {!githubToken && (
              <button
                type="button"
                onClick={handleReconnectGitHub}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#0d1117] hover:bg-amber-300"
              >
                Reconnect GitHub
              </button>
            )}
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span>{syncError}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                void runGitHubSync({
                  user: firebaseUser,
                  token: githubToken,
                  usernameHint: username,
                  forksFlag: includeForks,
                  thresholdValue: thresholdDays,
                })
              }
              className="rounded-lg border border-rose-400/40 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/20"
            >
              Retry
            </button>
          </div>
        )}

        {truncatedNotice && (
          <p className="mb-4 rounded-xl border border-[#26303d] bg-[#161b22] px-3.5 py-2 text-[11px] text-[#8b949e]">
            {truncatedNotice}
          </p>
        )}

        {toast && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-3">
              {toast.undoLogId && (
                <button
                  type="button"
                  onClick={() => {
                    void handleDeleteLog(toast.undoLogId!);
                    setToast(null);
                  }}
                  className="font-semibold text-emerald-300 underline-offset-2 hover:underline"
                >
                  Undo
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-emerald-300/70 hover:text-emerald-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Sync Loading Skeleton */}
        {(syncLoading || firestoreLoading) && repos.length === 0 && (
          <div className="mb-4 space-y-3">
            <div className="flex items-center gap-2 rounded-xl border border-[#26303d] bg-[#161b22] px-4 py-3 text-xs text-[#c9d1d9]">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              <span>
                {syncLoading
                  ? `Scanning public repos and 60-day commits for @${username}...`
                  : 'Loading your saved logs and repo cache from Firestore...'}
              </span>
            </div>
          </div>
        )}

        {/* SCREEN 1: RADAR */}
        {activeTab === 'radar' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
              <div>
                <h1 className="text-base font-semibold text-[#e6edf3]">
                  Quiet Repos Radar
                </h1>
                <p className="mt-0.5 text-xs text-[#8b949e]">
                  Public repos active in last 60d, no commits for {thresholdDays}+ days
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isAuthenticatedMode && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#26303d] bg-[#0d1117] px-2.5 py-1.5 text-[11px] text-[#9da7b3]">
                    <input
                      type="checkbox"
                      checked={includeForks}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setIncludeForks(next);
                        void runGitHubSync({
                          user: firebaseUser,
                          token: githubToken,
                          usernameHint: username,
                          forksFlag: next,
                          thresholdValue: thresholdDays,
                        });
                      }}
                      className="accent-amber-400"
                    />
                    Include forks
                  </label>
                )}

                <div className="flex items-center gap-2 rounded-xl border border-[#26303d] bg-[#0d1117] px-2.5 py-1.5">
                  <span className="text-[11px] text-[#8b949e]">Quiet after</span>
                  <button
                    type="button"
                    aria-label="Decrease quiet days threshold"
                    disabled={thresholdDays <= MIN_THRESHOLD_DAYS}
                    onClick={() => handleThresholdChange(thresholdDays - 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#26303d] bg-[#161b22] text-[#e6edf3] hover:border-[#48566a] disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[2.25rem] text-center font-mono text-xs font-semibold text-amber-300">
                    {thresholdDays}d
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quiet days threshold"
                    disabled={thresholdDays >= MAX_THRESHOLD_DAYS}
                    onClick={() => handleThresholdChange(thresholdDays + 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#26303d] bg-[#161b22] text-[#e6edf3] hover:border-[#48566a] disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {!syncLoading && !firestoreLoading && repos.length === 0 ? (
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-6 text-center">
                <GitBranch className="mx-auto h-8 w-8 text-[#8b949e]" />
                <h2 className="mt-3 text-sm font-semibold text-[#e6edf3]">
                  No public repos active in the last 60 days
                </h2>
                <p className="mt-1 text-xs text-[#8b949e]">
                  Push a commit to a public repo, try including forks, or log a manual blocker/win anytime.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {isAuthenticatedMode && (
                    <button
                      type="button"
                      onClick={() =>
                        void runGitHubSync({
                          user: firebaseUser,
                          token: githubToken,
                          usernameHint: username,
                          forksFlag: includeForks,
                          thresholdValue: thresholdDays,
                        })
                      }
                      className="rounded-xl border border-[#303b4a] bg-[#0d1117] px-3.5 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#48566a]"
                    >
                      Sync GitHub again
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQuickLogOpen(true)}
                    className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0d1117] hover:bg-amber-300"
                  >
                    Log a blocker or win
                  </button>
                </div>
              </div>
            ) : unansweredStalls.length > 0 ? (
              <div className="space-y-3">
                {unansweredStalls.map((analysis) => (
                  <RepoStallCard
                    key={analysis.repo.repoId}
                    analysis={analysis}
                    onAnswer={handleRadarAnswer}
                  />
                ))}
              </div>
            ) : repos.length > 0 ? (
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-6 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                <h2 className="mt-3 text-sm font-semibold text-[#e6edf3]">
                  All caught up — 0 unanswered stalls
                </h2>
                <p className="mt-1 text-xs text-[#8b949e]">
                  Every public repo quiet for {thresholdDays}+ days already has a reason
                  logged.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('timelines')}
                    className="rounded-xl border border-[#303b4a] bg-[#0d1117] px-3.5 py-2 text-xs font-medium text-[#e6edf3] hover:border-[#48566a]"
                  >
                    Inspect timelines
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickLogOpen(true)}
                    className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-[#0d1117] hover:bg-amber-300"
                  >
                    Log a blocker or win
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* SCREEN 2: TIMELINES */}
        {activeTab === 'timelines' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
              <div>
                <h1 className="text-base font-semibold text-[#e6edf3]">
                  60-Day Burst &amp; Gap Timelines
                </h1>
                <p className="mt-0.5 text-xs text-[#8b949e]">
                  Commits cluster into bursts; {thresholdDays}d+ quiet stretches show why they stopped.
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#9da7b3]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" />
                  Commit burst
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-xs border border-amber-500/40 gap-hatch" />
                  Untagged gap
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-4 rounded-xs border border-[#384454] gap-hatch-resolved" />
                  Explained gap
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', `All (${analyses.length})`],
                    ['stalled', `Quiet (${dashboardStats.stalledRepos.length})`],
                    ['active', `Active (${dashboardStats.activeRepos.length})`],
                    ['done', `Done (${dashboardStats.doneRepos.length})`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTimelineFilter(value)}
                    className={`rounded-full border px-3 py-1 font-mono text-[11px] transition ${
                      timelineFilter === value
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                        : 'border-[#26303d] bg-[#0d1117] text-[#8b949e] hover:text-[#e6edf3]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTimelines.length > 0 ? (
              <div className="space-y-3">
                {filteredTimelines.map((analysis) => (
                  <ProjectTimeline
                    key={analysis.repo.repoId}
                    analysis={analysis}
                    onTagGap={(a, gap, reason, note) => {
                      void upsertGapLog(a, gap, reason, note);
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-6 text-center text-xs text-[#8b949e]">
                {repos.length === 0
                  ? 'No public repos synced from the last 60 days yet.'
                  : 'No projects match this filter right now.'}
              </div>
            )}
          </div>
        )}

        {/* SCREEN 3: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-3.5">
                <p className="font-mono text-[11px] text-[#8b949e]">ACTIVE</p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">
                  {dashboardStats.activeRepos.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-3.5">
                <p className="font-mono text-[11px] text-[#8b949e]">QUIET</p>
                <p className="mt-1 text-2xl font-bold text-amber-300">
                  {dashboardStats.stalledRepos.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-3.5">
                <p className="font-mono text-[11px] text-[#8b949e]">DONE</p>
                <p className="mt-1 text-2xl font-bold text-[#e6edf3]">
                  {dashboardStats.doneRepos.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#26303d] bg-[#161b22] p-3.5">
                <p className="font-mono text-[11px] text-[#8b949e]">WINS</p>
                <p className="mt-1 text-2xl font-bold text-sky-300">
                  {dashboardStats.totalWins}
                </p>
              </div>
            </div>

            <WeeklySummaryCard
              stats={dashboardStats}
              weekKey={weekKey}
              isDemo={inDemo}
              summary={weeklySummary}
              loading={summaryLoading}
              error={summaryError}
              onGenerate={() => {
                if (!firebaseUser || inDemo) return;
                void (async () => {
                  setSummaryLoading(true);
                  setSummaryError(null);
                  try {
                    const idToken = await firebaseUser.getIdToken();
                    const payload = buildWeeklySummaryPayload({
                      weekKey,
                      thresholdDays,
                      stats: dashboardStats,
                      logs,
                      repos,
                    });
                    const res = await requestWeeklySummary({ idToken, payload });
                    const record: WeeklySummaryRecord = {
                      weekKey,
                      sentences: res.sentences,
                      logCountUsed: dashboardStats.totalProblemLogs,
                      repoCountUsed: repos.length,
                      model: res.model,
                      generatedAtMs: Date.now(),
                    };
                    setWeeklySummary(record);
                    try {
                      await saveWeeklySummaryToFirestore(firebaseUser.uid, record);
                    } catch (saveErr) {
                      setFirestoreError(formatFirestoreError(saveErr));
                    }
                  } catch (err) {
                    setSummaryError(
                      err instanceof Error
                        ? err.message
                        : 'Could not generate summary.'
                    );
                  } finally {
                    setSummaryLoading(false);
                  }
                })();
              }}
            />

            <TopBlockersCard
              totalProblemLogs={dashboardStats.totalProblemLogs}
              hasEnoughForPatterns={dashboardStats.hasEnoughForPatterns}
              logsNeededForPatterns={dashboardStats.logsNeededForPatterns}
              topBlockers={dashboardStats.topBlockers}
              logs={logs}
            />

            <section className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-[#e6edf3]">
                    Stalled Projects
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-[#8b949e]">
                  {thresholdDays}d+ threshold
                </span>
              </div>

              {repos.length === 0 ? (
                <p className="mt-2 text-xs text-[#8b949e]">
                  No public repos active in the last 60 days yet. Sync GitHub or try demo mode.
                </p>
              ) : dashboardStats.stalledRepos.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {dashboardStats.stalledRepos.map((item) => {
                    const log = item.trailingGap?.log ?? null;
                    const reason = log?.reason ?? null;
                    const meta = reason ? REASON_MAP[reason] : null;
                    return (
                      <li
                        key={item.repo.repoId}
                        className="rounded-xl border border-[#222a35] bg-[#0d1117] px-3 py-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-semibold text-[#e6edf3]">
                              {item.repo.name}
                            </span>
                            <span className="ml-2 font-mono text-[11px] text-amber-300">
                              {item.daysSinceLastCommit}d quiet
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {meta ? (
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                  TONE_CLASSES[meta.tone].pill
                                }`}
                              >
                                {meta.label}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveTab('radar')}
                                className="rounded-full border border-dashed border-amber-500/45 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 hover:border-amber-400"
                              >
                                Answer in Radar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setTimelineFilter('stalled');
                                setActiveTab('timelines');
                              }}
                              className="text-[11px] text-[#8b949e] hover:text-[#e6edf3]"
                            >
                              Timeline
                            </button>
                          </div>
                        </div>
                        {log?.note && (
                          <p className="mt-1.5 text-[11px] text-[#9da7b3]">
                            “{log.note}”
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-[#8b949e]">
                  No repos currently stalled past {thresholdDays} days.
                </p>
              )}
            </section>

            <CommitHoursChart
              buckets={dashboardStats.commitHours}
              totalCommits={dashboardStats.totalCommitsAnalyzed}
              hasEnoughCommits={dashboardStats.hasEnoughCommitsForHours}
              peakHoursRange={dashboardStats.peakHoursRange}
            />

            <section className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#e6edf3]">
                  Recent Logs
                </h2>
                <span className="font-mono text-[11px] text-[#8b949e]">
                  {filteredLogs.length} shown
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', `All (${logs.length})`],
                    ['stall', `Stalls (${logs.filter((l) => l.kind === 'stall').length})`],
                    ['blocker', `Blockers (${logs.filter((l) => l.kind === 'blocker').length})`],
                    ['win', `Wins (${logs.filter((l) => l.kind === 'win').length})`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setLogFilter(value)}
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] transition ${
                      logFilter === value
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                        : 'border-[#26303d] bg-[#0d1117] text-[#8b949e] hover:text-[#e6edf3]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredLogs.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {filteredLogs.slice(0, 10).map((log) => {
                    const meta = log.reason ? REASON_MAP[log.reason] : null;
                    const dateLabel = formatShortDate(formatLocalDayKey(log.createdAtMs));
                    return (
                      <li
                        key={log.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[#222a35] bg-[#0d1117] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {log.kind === 'win' ? (
                              <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                                Win
                              </span>
                            ) : meta ? (
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                  TONE_CLASSES[meta.tone].pill
                                }`}
                              >
                                {meta.label}
                              </span>
                            ) : (
                              <span className="rounded-full border border-[#303b4a] px-2 py-0.5 text-[11px] text-[#8b949e]">
                                Blocker
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-[#8b949e]">
                              {log.repoName ?? 'General'}
                            </span>
                            <span className="font-mono text-[10px] text-[#6e7681]">
                              · {dateLabel}
                              {log.gapDays ? ` · ${log.gapDays}d gap` : ''}
                            </span>
                          </div>
                          {log.note && (
                            <p className="mt-1 text-[#c9d1d9]">“{log.note}”</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLog(log.id)}
                          aria-label="Delete log"
                          className="shrink-0 rounded p-1 text-[#6e7681] hover:bg-[#161b22] hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-[#8b949e]">
                  No logs match this filter yet.
                </p>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#26303d] bg-[#0d1117]/95 backdrop-blur sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === 'radar' ? 'text-amber-300' : 'text-[#8b949e]'
            }`}
          >
            <Radar className="h-4 w-4" />
            <span>Radar</span>
            {unansweredStalls.length > 0 && (
              <span className="absolute right-[26%] top-2 rounded-full bg-amber-400 px-1.5 font-mono text-[10px] font-bold text-[#0d1117]">
                {unansweredStalls.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timelines')}
            className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === 'timelines' ? 'text-amber-300' : 'text-[#8b949e]'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Timelines</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              activeTab === 'dashboard' ? 'text-amber-300' : 'text-[#8b949e]'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Dashboard</span>
          </button>
        </div>
      </nav>

      <QuickLogModal
        open={quickLogOpen}
        repos={repos}
        onClose={() => setQuickLogOpen(false)}
        onSubmit={(payload) => void handleQuickLogSubmit(payload)}
      />
    </div>
  );
}

export default App;
