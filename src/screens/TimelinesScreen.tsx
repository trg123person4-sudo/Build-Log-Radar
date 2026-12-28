import { ProjectTimeline } from '../components/ProjectTimeline';
import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type {
  DashboardStats,
  ProjectStatus,
  ProjectTimelineAnalysis,
  RepoActivity,
  StallReason,
  TimelineGap,
} from '../types/radar';

export type TimelineFilter = 'all' | ProjectStatus;

export interface TimelinesScreenProps {
  thresholdDays: number;
  repos: RepoActivity[];
  analyses: ProjectTimelineAnalysis[];
  filteredTimelines: ProjectTimelineAnalysis[];
  dashboardStats: DashboardStats;
  timelineFilter: TimelineFilter;
  onChangeFilter: (next: TimelineFilter) => void;
  onTagGap: (
    analysis: ProjectTimelineAnalysis,
    gap: TimelineGap,
    reason: StallReason,
    note: string
  ) => void;
}

export function TimelinesScreen({
  thresholdDays,
  repos,
  analyses,
  filteredTimelines,
  dashboardStats,
  timelineFilter,
  onChangeFilter,
  onTagGap,
}: TimelinesScreenProps) {
  return (
    <section aria-labelledby="timelines-heading" className="space-y-4">
      <header>
        <h1 id="timelines-heading" className={UI_TEXT.title}>
          Where were the gaps, and why?
        </h1>
        <p className={`mt-1 ${UI_TEXT.detail}`}>
          Last 60 days. Quiet gaps start at {thresholdDays}+ days without commits.
        </p>

        {/* Legend pairing color & pattern */}
        <div className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 ${UI_TEXT.detail}`}>
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span aria-hidden="true" className="h-3 w-3 bg-momentum" />
            Commits
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span aria-hidden="true" className="h-3 w-3 bg-friction" />
            Unexplained gap
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span
              aria-hidden="true"
              className="gap-hatch-explained h-3 w-4 border border-ink"
            />
            Explained gap
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span
              aria-hidden="true"
              className="gap-hatch-done h-3 w-4 border border-ink"
            />
            Done
          </span>
        </div>

        {/* Filter chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ['all', `All (${analyses.length})`],
              ['stalled', `Quiet (${dashboardStats.stalledRepos.length})`],
              ['active', `Active (${dashboardStats.activeRepos.length})`],
              ['done', `Done (${dashboardStats.doneRepos.length})`],
            ] as const
          ).map(([value, label]) => {
            const isSelected = timelineFilter === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChangeFilter(value)}
                className={`min-h-[44px] rounded-[2px] border border-ink px-3 text-[13px] font-medium transition-colors motion-reduce:transition-none ${
                  UI_CONTROL.focusBg
                } ${
                  isSelected
                    ? 'bg-ink text-surface'
                    : 'bg-surface text-ink hover:bg-bg'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </header>

      <div className={UI_CARD}>
        {filteredTimelines.length > 0 ? (
          <div className="divide-y divide-line">
            {filteredTimelines.map((analysis) => (
              <ProjectTimeline
                key={analysis.repo.repoId}
                analysis={analysis}
                onTagGap={onTagGap}
              />
            ))}
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            <p className={UI_TEXT.body}>
              {repos.length === 0
                ? 'No public projects committed in the last 60 days.'
                : 'No projects match this filter right now.'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
