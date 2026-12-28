import { useState } from 'react';
import { RepoStallCard } from '../components/RepoStallCard';
import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type {
  ProjectTimelineAnalysis,
  RepoActivity,
  StallReason,
} from '../types/radar';

export interface RadarScreenProps {
  thresholdDays: number;
  isAuthenticatedMode: boolean;
  syncLoading: boolean;
  firestoreLoading: boolean;
  repos: RepoActivity[];
  unansweredStalls: ProjectTimelineAnalysis[];
  onSyncGitHub: () => void;
  onAnswer: (
    analysis: ProjectTimelineAnalysis,
    reason: StallReason,
    note: string
  ) => void;
  onOpenTimelines: () => void;
  onOpenQuickLog: () => void;
}

export function RadarScreen({
  thresholdDays,
  isAuthenticatedMode,
  syncLoading,
  firestoreLoading,
  repos,
  unansweredStalls,
  onSyncGitHub,
  onAnswer,
  onOpenTimelines,
  onOpenQuickLog,
}: RadarScreenProps) {
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const [collapsedDefault, setCollapsedDefault] = useState(false);

  const firstRepoId = unansweredStalls[0]?.repo.repoId ?? null;
  const openRepoId = collapsedDefault
    ? null
    : unansweredStalls.find((a) => a.repo.repoId === selectedRepoId)?.repo
        .repoId ?? firstRepoId;

  const isLoading = (syncLoading || firestoreLoading) && repos.length === 0;

  return (
    <section aria-labelledby="radar-heading" className="space-y-4">
      <header>
        <h1 id="radar-heading" className={UI_TEXT.title}>
          {unansweredStalls.length > 0 ? (
            <>
              <span className="text-friction-text">
                {unansweredStalls.length}{' '}
                {unansweredStalls.length === 1 ? 'project needs' : 'projects need'}
              </span>{' '}
              an answer
            </>
          ) : (
            'Which project needs an answer?'
          )}
        </h1>
        <p className={`mt-1 ${UI_TEXT.detail}`}>
          No commits for {thresholdDays}+ days, active in the last 60 days.
        </p>
      </header>

      <div className={UI_CARD}>
        {isLoading ? (
          <div
            aria-busy="true"
            aria-label="Loading projects"
            className="divide-y divide-line px-4"
          >
            <div className="space-y-3 py-4">
              <div className="h-5 w-44 rounded-[2px] bg-bg" />
              <div className="h-4 w-64 rounded-[2px] bg-bg" />
              <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="h-11 rounded-[2px] bg-bg" />
                ))}
              </div>
            </div>
            <div className="py-4">
              <div className="h-5 w-48 rounded-[2px] bg-bg" />
            </div>
          </div>
        ) : repos.length === 0 ? (
          <div className="p-4 sm:p-6">
            <p className={UI_TEXT.body}>
              No public projects committed in the last 60 days.
            </p>
            <p className={`mt-1 ${UI_TEXT.detail}`}>
              Check forked projects in Menu, check GitHub again, or log an update manually.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {isAuthenticatedMode && (
                <button
                  type="button"
                  onClick={onSyncGitHub}
                  className={`${UI_CONTROL.secondaryBtn} ${UI_CONTROL.focus}`}
                >
                  Check GitHub again
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuickLog}
                className={`${UI_CONTROL.primaryBtn} ${UI_CONTROL.focus}`}
              >
                Log a blocker or win
              </button>
            </div>
          </div>
        ) : unansweredStalls.length > 0 ? (
          <div className="divide-y divide-line">
            {unansweredStalls.map((analysis) => {
              const isOpen = analysis.repo.repoId === openRepoId;
              return (
                <RepoStallCard
                  key={analysis.repo.repoId}
                  analysis={analysis}
                  isOpen={isOpen}
                  onToggle={(nextOpen) => {
                    if (nextOpen) {
                      setCollapsedDefault(false);
                      setSelectedRepoId(analysis.repo.repoId);
                    } else if (isOpen) {
                      setCollapsedDefault(true);
                      setSelectedRepoId(null);
                    }
                  }}
                  onAnswer={onAnswer}
                />
              );
            })}
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            <p className={UI_TEXT.body}>
              <span className="font-semibold text-momentum-text">
                All answered.
              </span>{' '}
              Nothing needs an explanation right now.
            </p>
            <p className={`mt-1 ${UI_TEXT.detail}`}>
              Every project quiet for {thresholdDays}+ days already has a reason logged.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenTimelines}
                className={`${UI_CONTROL.secondaryBtn} ${UI_CONTROL.focus}`}
              >
                View timelines
              </button>
              <button
                type="button"
                onClick={onOpenQuickLog}
                className={`${UI_CONTROL.primaryBtn} ${UI_CONTROL.focus}`}
              >
                Log a blocker or win
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
