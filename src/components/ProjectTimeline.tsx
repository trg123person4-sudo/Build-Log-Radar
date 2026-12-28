import { useState, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import {
  formatShortDate,
  REASON_MAP,
  STALL_REASONS,
  WINDOW_DAYS,
} from '../lib/radar';
import { UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type {
  ProjectTimelineAnalysis,
  StallReason,
  TimelineGap,
} from '../types/radar';

interface ProjectTimelineProps {
  analysis: ProjectTimelineAnalysis;
  onTagGap: (
    analysis: ProjectTimelineAnalysis,
    gap: TimelineGap,
    reason: StallReason,
    note: string
  ) => void;
}

export function ProjectTimeline({ analysis, onTagGap }: ProjectTimelineProps) {
  const [selectedDayInfo, setSelectedDayInfo] = useState<string | null>(null);
  const [activeGapId, setActiveGapId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const {
    repo,
    days,
    bursts,
    gaps,
    totalCommitsInWindow,
    status,
    daysSinceLastCommit,
  } = analysis;

  const maxDailyCommits = Math.max(1, ...days.map((d) => d.commitCount));
  const activeGap = gaps.find((g) => g.id === activeGapId) ?? null;

  const openGap = (gap: TimelineGap) => {
    setActiveGapId((prev) => (prev === gap.id ? null : gap.id));
    setDraftNote(gap.log?.note ?? '');
    setSelectedDayInfo(null);
  };

  // For narrow gaps on 390px screens, tapping nearby on the strip selects the closest gap
  const handleStripClick = (event: MouseEvent<HTMLDivElement>) => {
    if (gaps.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const tappedIndex = Math.min(WINDOW_DAYS - 1, Math.floor(ratio * WINDOW_DAYS));

    // Only intercept if user tapped an empty day or inside/near a gap
    const tappedDay = days[tappedIndex];
    if (tappedDay && tappedDay.commitCount > 0 && !tappedDay.inGap) {
      return;
    }

    let closestGap = gaps[0];
    let bestDistance = Infinity;
    for (const gap of gaps) {
      const dist =
        tappedIndex < gap.startIndex
          ? gap.startIndex - tappedIndex
          : tappedIndex > gap.endIndex
            ? tappedIndex - gap.endIndex
            : 0;
      if (dist < bestDistance) {
        bestDistance = dist;
        closestGap = gap;
      }
    }

    if (closestGap) {
      openGap(closestGap);
    }
  };

  const statusBadge =
    status === 'active' ? (
      <span className="text-[13px] font-semibold text-momentum-text">
        Active
      </span>
    ) : status === 'done' ? (
      <span className="text-[13px] font-medium text-muted">Done</span>
    ) : (
      <span className="rounded-[2px] bg-friction px-1.5 py-0.5 text-[13px] font-medium leading-none text-ink">
        Quiet {daysSinceLastCommit ?? 0}d
      </span>
    );

  return (
    <article className="px-4 py-4">
      {/* Row Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            className={`${UI_TEXT.body} min-w-0 truncate font-semibold text-ink`}
            title={repo.name}
          >
            {repo.name}
          </h2>
          {statusBadge}
        </div>
        <span className={UI_TEXT.detail}>
          {totalCommitsInWindow} commits · {bursts.length}{' '}
          {bursts.length === 1 ? 'burst' : 'bursts'} · {gaps.length}{' '}
          {gaps.length === 1 ? 'gap' : 'gaps'}
        </span>
      </div>

      {/* 60-Day Engineering Logbook Strip */}
      <div className="mt-3">
        <div
          onClick={handleStripClick}
          className="relative h-14 w-full cursor-pointer rounded-[2px] border border-ink bg-bg"
        >
          {/* Gap Spans */}
          {gaps.map((gap) => {
            const leftPct = (gap.startIndex / WINDOW_DAYS) * 100;
            const widthPct =
              ((gap.endIndex - gap.startIndex + 1) / WINDOW_DAYS) * 100;
            const reasonMeta = gap.log?.reason
              ? REASON_MAP[gap.log.reason]
              : null;
            const isDone = gap.log?.reason === 'done';
            const isSelected = activeGapId === gap.id;
            const rangeText = `${formatShortDate(gap.startDayKey)}–${
              gap.isOngoing ? 'Today' : formatShortDate(gap.endDayKey)
            }`;

            return (
              <button
                key={gap.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openGap(gap);
                }}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                aria-label={`${gap.days}-day gap (${rangeText})${
                  reasonMeta ? `: ${reasonMeta.label}` : ', unexplained'
                }`}
                className={`absolute inset-y-0 z-10 flex min-h-[44px] items-center justify-center overflow-hidden px-0.5 transition-opacity ${
                  UI_CONTROL.focus
                } ${
                  isDone
                    ? 'gap-hatch-done border-x border-ink/40'
                    : reasonMeta
                      ? 'gap-hatch-explained border-x border-friction/60'
                      : 'bg-friction text-ink'
                } ${isSelected ? 'ring-2 ring-inset ring-ink' : ''}`}
              >
                {reasonMeta ? (
                  gap.days >= 6 ? (
                    <span
                      className={`max-w-full truncate rounded-[2px] border border-ink bg-surface px-1 py-0.5 text-[13px] font-medium leading-none text-ink ${
                        gap.days >= 12 ? 'inline-block' : 'hidden sm:inline-block'
                      }`}
                    >
                      {gap.days >= 10 ? reasonMeta.label : reasonMeta.shortLabel}
                    </span>
                  ) : null
                ) : gap.days >= 5 ? (
                  <span className="truncate text-[13px] font-semibold leading-none text-ink tabular-nums">
                    {gap.days}d
                  </span>
                ) : null}
              </button>
            );
          })}

          {/* Commit Bars */}
          <div className="pointer-events-none relative z-20 flex h-full w-full items-end gap-px px-0.5">
            {days.map((day) => {
              if (day.commitCount === 0) {
                return <div key={day.dayKey} className="h-full flex-1" />;
              }

              const ratio = day.commitCount / maxDailyCommits;
              const heightPct = Math.max(28, Math.round(ratio * 100));

              return (
                <button
                  key={day.dayKey}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedDayInfo(
                      `${day.label} · ${day.commitCount} ${
                        day.commitCount === 1 ? 'commit' : 'commits'
                      }`
                    );
                  }}
                  aria-label={`${day.label}: ${day.commitCount} commits`}
                  style={{ height: `${heightPct}%` }}
                  className={`pointer-events-auto flex-1 bg-momentum transition-opacity hover:opacity-80 ${UI_CONTROL.focus}`}
                />
              );
            })}
          </div>
        </div>

        <div className={`mt-1.5 flex items-center justify-between ${UI_TEXT.detail}`}>
          <span>60d ago</span>
          <span className="truncate px-2">
            {selectedDayInfo ??
              (gaps.length > 0 ? 'Tap a gap to inspect or tag' : 'No quiet gaps')}
          </span>
          <span>Today</span>
        </div>
      </div>

      {/* Inline Selected Gap Details & Tagging (only shown on tap — no gap list underneath) */}
      {activeGap && (
        <div className="mt-4 border-t border-line pt-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className={`${UI_TEXT.body} font-medium text-ink`}>
                {formatShortDate(activeGap.startDayKey)} –{' '}
                {activeGap.isOngoing
                  ? 'Today'
                  : formatShortDate(activeGap.endDayKey)}{' '}
                <span className={UI_TEXT.detail}>
                  ({activeGap.days}d quiet)
                </span>
              </p>
              {activeGap.log?.reason ? (
                <p className={`mt-1 ${UI_TEXT.detail} text-ink`}>
                  Reason: {REASON_MAP[activeGap.log.reason].label}
                  {activeGap.log.note ? ` — “${activeGap.log.note}”` : ''}
                </p>
              ) : (
                <p className={`mt-1 ${UI_TEXT.detail} text-friction-text`}>
                  Needs an answer — tap a reason below:
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveGapId(null)}
              aria-label="Close gap details"
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-ink bg-surface text-ink hover:bg-bg ${UI_CONTROL.focus}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STALL_REASONS.map((r) => {
              const isCurrent = activeGap.log?.reason === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => {
                    onTagGap(analysis, activeGap, r.id, draftNote.trim());
                    setActiveGapId(null);
                  }}
                  className={`min-h-[44px] rounded-[2px] border border-ink px-3 text-[13px] font-medium transition-colors motion-reduce:transition-none ${
                    UI_CONTROL.focus
                  } ${
                    isCurrent
                      ? 'bg-ink text-surface'
                      : 'bg-surface text-ink hover:bg-bg'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <label htmlFor={`gap-note-${activeGap.id}`} className="sr-only">
              Note for this gap
            </label>
            <textarea
              id={`gap-note-${activeGap.id}`}
              rows={2}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              maxLength={280}
              placeholder="Optional note before tapping a reason..."
              className={`${UI_CONTROL.input} min-h-[68px] resize-none py-2 text-[15px] leading-[1.45]`}
            />
            <p className={`mt-1 text-right ${UI_TEXT.detail}`}>
              {draftNote.length}/280
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
