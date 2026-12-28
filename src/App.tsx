import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AppHeader, type AppTab } from './components/AppHeader';
import { AuthGate } from './components/AuthGate';
import { QuickLogModal } from './components/QuickLogModal';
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
} from './lib/github';
import { loadLocalWorkspace, saveLocalWorkspace } from './lib/localCache';
import {
  analyzeRepoTimeline,
  buildStallLogId,
  clampThresholdDays,
  computeDashboardStats,
  DEFAULT_THRESHOLD_DAYS,
  REASON_MAP,
} from './lib/radar';
import { requestWeeklySummary } from './lib/summaryApi';
import {
  buildWeeklySummaryPayload,
  getLocalWeekKey,
} from './lib/summaryShared';
import {
  DashboardScreen,
  type LogFilter,
} from './screens/DashboardScreen';
import { RadarScreen } from './screens/RadarScreen';
import {
  TimelinesScreen,
  type TimelineFilter,
} from './screens/TimelinesScreen';
import { UI_CONTROL, UI_TEXT } from './styles/tokens';
import type {
  LogKind,
  ProjectTimelineAnalysis,
  RadarLog,
  RepoActivity,
  StallReason,
  TimelineGap,
  WeeklySummaryRecord,
} from './types/radar';

function formatTimeAgo(epochMs: number | null): string {
  if (!epochMs) return 'Not checked yet';
  const diffMins = Math.floor((Date.now() - epochMs) / 60_000);
  if (diffMins < 1) return 'Checked just now';
  if (diffMins < 60) return `Checked ${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Checked ${diffHours}h ago`;
  return `Checked ${Math.floor(diffHours / 24)}d ago`;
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
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [weeklySummary, setWeeklySummary] = useState<WeeklySummaryRecord | null>(
    null
  );
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [syncLoading, setSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [rateLimitError, setRateLimitError] = useState<string | null>(null);
  const [truncatedNotice, setTruncatedNotice] = useState<string | null>(null);

  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    undoLogId?: string;
  } | null>(null);

  const syncInFlightRef = useRef(false);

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
        setLastSyncedAtMs(syncedAtMs);

        if (result.truncatedRepoCount > 0) {
          setTruncatedNotice(
            `Showing your 20 most recently active projects (${result.truncatedRepoCount} older projects skipped).`
          );
        }

        if (options.user) {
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
          }
        }
      } catch (err) {
        if (err instanceof GitHubRateLimitError) {
          setRateLimitError(err.message);
        } else if (err instanceof GitHubApiError) {
          if (err.status === 401) {
            setGithubToken(null);
          }
          setSyncError(err.message);
        } else {
          setSyncError(
            err instanceof Error
              ? err.message
              : 'Could not load GitHub projects.'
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
    setToast({ message: 'Demo data reset.' });
  };

  const handleGitHubSignIn = async () => {
    if (!isFirebaseConfigured) {
      setAuthNotice(
        'GitHub sign-in is not configured here yet. Click "Try demo" to explore the app.'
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
      setToast({ message: 'GitHub reconnected.' });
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
  const syncFailed = Boolean(syncError || rateLimitError);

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
      try {
        await saveRadarLogToFirestore(firebaseUser.uid, nextLog);
        setFirestoreError(null);
      } catch (err) {
        setLogs(previousLogs);
        setToast(null);
        setFirestoreError(formatFirestoreError(err));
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
          ? 'Logged win.'
          : `Logged blocker${
              payload.reason ? ` (${REASON_MAP[payload.reason].label})` : ''
            }.`,
      undoLogId: id,
    });

    if (isAuthenticatedMode && firebaseUser) {
      try {
        await saveRadarLogToFirestore(firebaseUser.uid, nextLog);
        setFirestoreError(null);
      } catch (err) {
        setLogs(previousLogs);
        setToast(null);
        setFirestoreError(formatFirestoreError(err));
      }
    }
  };

  const handleDeleteLog = async (logId: string) => {
    const previousLogs = logs;
    setLogs((prev) => prev.filter((item) => item.id !== logId));
    setToast({ message: 'Removed log entry.' });

    if (isAuthenticatedMode && firebaseUser) {
      try {
        await deleteRadarLogFromFirestore(firebaseUser.uid, logId);
        setFirestoreError(null);
      } catch (err) {
        setLogs(previousLogs);
        setToast(null);
        setFirestoreError(formatFirestoreError(err));
      }
    }
  };

  const handleGenerateSummary = () => {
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
          err instanceof Error ? err.message : 'Could not generate summary.'
        );
      } finally {
        setSummaryLoading(false);
      }
    })();
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-4">
        <p className={UI_TEXT.detail}>Checking session...</p>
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
    <div className="min-h-screen bg-bg pb-24 text-ink sm:pb-12">
      <AppHeader
        activeTab={activeTab}
        unansweredCount={unansweredStalls.length}
        inDemo={inDemo}
        isAuthenticatedMode={isAuthenticatedMode}
        username={username}
        lastSyncedLabel={formatTimeAgo(lastSyncedAtMs)}
        syncLoading={syncLoading}
        syncFailed={syncFailed}
        thresholdDays={thresholdDays}
        includeForks={includeForks}
        authLoading={authLoading}
        onChangeTab={setActiveTab}
        onOpenQuickLog={() => setQuickLogOpen(true)}
        onThresholdChange={handleThresholdChange}
        onToggleForks={(next) => {
          setIncludeForks(next);
          void runGitHubSync({
            user: firebaseUser,
            token: githubToken,
            usernameHint: username,
            forksFlag: next,
            thresholdValue: thresholdDays,
          });
        }}
        onSyncNow={() =>
          void runGitHubSync({
            user: firebaseUser,
            token: githubToken,
            usernameHint: username,
            forksFlag: includeForks,
            thresholdValue: thresholdDays,
          })
        }
        onReconnectGitHub={() => void handleReconnectGitHub()}
        onSignOut={() => void handleSignOut()}
        onResetDemo={resetDemo}
        onExitDemo={() => setInDemo(false)}
      />

      <main className="mx-auto max-w-[720px] px-4 pb-12 pt-8">
        {firestoreError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-ink bg-surface px-4 py-2"
          >
            <span className={`${UI_TEXT.detail} font-medium text-friction-text`}>
              {firestoreError}
            </span>
            <button
              type="button"
              onClick={() => setFirestoreError(null)}
              className={`min-h-[44px] px-2 ${UI_TEXT.detail} hover:text-ink ${UI_CONTROL.focus}`}
            >
              Dismiss
            </button>
          </div>
        )}

        {(rateLimitError || syncError) && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-ink bg-surface px-4 py-2"
          >
            <span className={`${UI_TEXT.detail} font-medium text-friction-text`}>
              {rateLimitError ?? syncError}
            </span>
            <div className="flex items-center gap-2">
              {!githubToken && (
                <button
                  type="button"
                  onClick={() => void handleReconnectGitHub()}
                  className={`${UI_CONTROL.primaryBtn} ${UI_CONTROL.focus}`}
                >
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
                className={`${UI_CONTROL.secondaryBtn} ${UI_CONTROL.focus}`}
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {truncatedNotice && (
          <p className={`mb-6 ${UI_TEXT.detail}`}>{truncatedNotice}</p>
        )}

        {toast && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-3 rounded-[2px] border border-ink bg-surface px-4 py-2"
          >
            <span className={`${UI_TEXT.detail} text-ink`}>
              {toast.message}
            </span>
            <div className="flex items-center gap-2">
              {toast.undoLogId && (
                <button
                  type="button"
                  onClick={() => {
                    void handleDeleteLog(toast.undoLogId!);
                    setToast(null);
                  }}
                  className={`min-h-[44px] px-2 ${UI_TEXT.detail} font-semibold text-ink underline underline-offset-4 ${UI_CONTROL.focus}`}
                >
                  Undo
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className={`min-h-[44px] px-2 ${UI_TEXT.detail} hover:text-ink ${UI_CONTROL.focus}`}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {(syncLoading || firestoreLoading) && repos.length === 0 && activeTab !== 'radar' && (
          <p className={`mb-4 ${UI_TEXT.detail}`}>
            {syncLoading
              ? `Checking public projects for @${username}...`
              : 'Loading your saved logs...'}
          </p>
        )}

        {activeTab === 'radar' && (
          <RadarScreen
            thresholdDays={thresholdDays}
            isAuthenticatedMode={isAuthenticatedMode}
            syncLoading={syncLoading}
            firestoreLoading={firestoreLoading}
            repos={repos}
            unansweredStalls={unansweredStalls}
            onSyncGitHub={() =>
              void runGitHubSync({
                user: firebaseUser,
                token: githubToken,
                usernameHint: username,
                forksFlag: includeForks,
                thresholdValue: thresholdDays,
              })
            }
            onAnswer={handleRadarAnswer}
            onOpenTimelines={() => setActiveTab('timelines')}
            onOpenQuickLog={() => setQuickLogOpen(true)}
          />
        )}

        {activeTab === 'timelines' && (
          <TimelinesScreen
            thresholdDays={thresholdDays}
            repos={repos}
            analyses={analyses}
            filteredTimelines={filteredTimelines}
            dashboardStats={dashboardStats}
            timelineFilter={timelineFilter}
            onChangeFilter={setTimelineFilter}
            onTagGap={(a, gap, reason, note) => {
              void upsertGapLog(a, gap, reason, note);
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardScreen
            logs={logs}
            filteredLogs={filteredLogs}
            logFilter={logFilter}
            dashboardStats={dashboardStats}
            weekKey={weekKey}
            inDemo={inDemo}
            weeklySummary={weeklySummary}
            summaryLoading={summaryLoading}
            summaryError={summaryError}
            onGenerateSummary={handleGenerateSummary}
            onChangeLogFilter={setLogFilter}
            onDeleteLog={(logId) => void handleDeleteLog(logId)}
          />
        )}
      </main>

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
