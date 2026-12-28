import { useState } from 'react';
import { ExternalLink, MessageSquarePlus, X } from 'lucide-react';
import type {
  ProjectTimelineAnalysis,
  StallReason,
  TimelineGap,
} from '../types/radar';
import {
  formatShortDate,
  REASON_MAP,
  STALL_REASONS,
  WINDOW_DAYS,
} from '../lib/radar';
import { TONE_CLASSES } from '../lib/reasonStyles';

interface ProjectTimelineProps {
  analysis: ProjectTimelineAnalysis;
  onTagGap: (
    analysis: ProjectTimelineAnalysis,
    gap: TimelineGap,
    reason: StallReason,
    note: string
  ) => void;
}

const STATUS_BADGE: Record<
  ProjectTimelineAnalysis['status'],
  { label: string; className: string }
> = {
  active: {
    label: 'Active',
    className: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  },
  stalled: {
    label: 'Quiet',
    className: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  },
  done: {
    label: 'Done',
    className: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
  },
};

export function ProjectTimeline({ analysis, onTagGap }: ProjectTimelineProps) {
  const [selectedInfo, setSelectedInfo] = useState<string | null>(null);
  const [editingGapId, setEditingGapId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const { repo, days, bursts, gaps, totalCommitsInWindow, status, daysSinceLastCommit } =
    analysis;

  const maxDailyCommits = Math.max(
    1,
    ...days.map((d) => d.commitCount)
  );
  const statusMeta = STATUS_BADGE[status];

  const handleOpenGapEditor = (gap: TimelineGap) => {
    setEditingGapId(gap.id);
    setDraftNote(gap.log?.note ?? '');
  };

  return (
    <article className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold text-[#e6edf3]">
              {repo.name}
            </h3>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${statusMeta.className}`}
            >
              {status === 'stalled' && daysSinceLastCommit !== null
                ? `Quiet ${daysSinceLastCommit}d`
                : statusMeta.label}
            </span>
            {repo.language && (
              <span className="font-mono text-[11px] text-[#8b949e]">
                {repo.language}
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[#8b949e]">
            {totalCommitsInWindow} commits · {bursts.length}{' '}
            {bursts.length === 1 ? 'burst' : 'bursts'} · {gaps.length}{' '}
            {gaps.length === 1 ? 'gap' : 'gaps'}
          </p>
        </div>

        <a
          href={repo.htmlUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${repo.name} on GitHub`}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#26303d] bg-[#0d1117] text-[#8b949e] transition hover:text-[#e6edf3]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Standout 60-Day Burst & Gap Timeline */}
      <div className="mt-3.5 rounded-xl border border-[#222a35] bg-[#0d1117] p-3">
        <div className="relative h-14 w-full">
          {/* Gap overlays rendered cleanly behind commit bars */}
          {gaps.map((gap) => {
            const leftPct = (gap.startIndex / WINDOW_DAYS) * 100;
            const widthPct = ((gap.endIndex - gap.startIndex + 1) / WINDOW_DAYS) * 100;
            const isDone = gap.log?.reason === 'done';
            const isTagged = Boolean(gap.log);
            const reasonMeta = gap.log?.reason ? REASON_MAP[gap.log.reason] : null;
            const rangeText = `${formatShortDate(gap.startDayKey)}–${
              gap.isOngoing ? 'Today' : formatShortDate(gap.endDayKey)
            }`;

            return (
              <button
                key={gap.id}
                type="button"
                onClick={() => {
                  setSelectedInfo(
                    `${rangeText} · ${gap.days}d quiet${
                      reasonMeta ? ` (${reasonMeta.label})` : ' (untagged)'
                    }`
                  );
                  handleOpenGapEditor(gap);
                }}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                aria-label={`${gap.days}-day gap from ${rangeText}${
                  reasonMeta ? `, reason ${reasonMeta.label}` : ', untagged'
                }`}
                className={`absolute inset-y-0 z-10 flex items-center justify-center rounded-[3px] border transition ${
                  isDone
                    ? 'gap-hatch-resolved border-emerald-500/25 hover:border-emerald-400/60'
                    : isTagged
                      ? 'gap-hatch-resolved border-[#384454] hover:border-[#58697f]'
                      : 'gap-hatch border-amber-500/40 hover:border-amber-400'
                }`}
              >
                {gap.days >= 4 && (
                  <span
                    className={`rounded px-1 font-mono text-[10px] font-semibold ${
                      isTagged
                        ? 'bg-[#0d1117]/80 text-[#c9d1d9]'
                        : 'bg-[#0d1117]/85 text-amber-300'
                    }`}
                  >
                    {gap.days}d
                  </span>
                )}
              </button>
            );
          })}

          {/* 60 day columns for bursts and daily commits */}
          <div className="relative z-20 flex h-full w-full items-end gap-[1.5px] pointer-events-none">
            {days.map((day) => {
              if (day.commitCount === 0) {
                return (
                  <div
                    key={day.dayKey}
                    className="flex h-full flex-1 flex-col justify-end"
                  >
                    {day.inBurst && (
                      <div className="h-[2px] w-full rounded-full bg-emerald-500/35" />
                    )}
                  </div>
                );
              }

              const ratio = day.commitCount / maxDailyCommits;
              const heightPct = Math.max(28, Math.round(ratio * 100));

              return (
                <button
                  key={day.dayKey}
                  type="button"
                  onClick={() =>
                    setSelectedInfo(
                      `${day.label} · ${day.commitCount} ${
                        day.commitCount === 1 ? 'commit' : 'commits'
                      }`
                    )
                  }
                  aria-label={`${day.label}: ${day.commitCount} commits`}
                  style={{ height: `${heightPct}%` }}
                  className="pointer-events-auto flex-1 rounded-t-[2px] bg-emerald-400/90 transition hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-200"
                />
              );
            })}
          </div>
        </div>

        {/* Timeline axis & selected readout */}
        <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#6e7681]">
          <span>60d ago</span>
          <span className="truncate px-2 text-[#9da7b3]">
            {selectedInfo ?? 'Tap a bar or gap'}
          </span>
          <span>Today</span>
        </div>
      </div>

      {/* Gap Reason Callouts */}
      {gaps.length > 0 && (
        <div className="mt-3 space-y-2">
          {gaps.map((gap) => {
            const reasonMeta = gap.log?.reason
              ? REASON_MAP[gap.log.reason]
              : null;
            const rangeText = `${formatShortDate(gap.startDayKey)}–${
              gap.isOngoing ? 'Today' : formatShortDate(gap.endDayKey)
            }`;
            const isEditing = editingGapId === gap.id;

            return (
              <div
                key={gap.id}
                className="rounded-xl border border-[#222a35] bg-[#0d1117]/75 px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-[11px] text-[#8b949e]">
                      {rangeText} ({gap.days}d)
                    </span>
                    {reasonMeta ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          TONE_CLASSES[reasonMeta.tone].pill
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            TONE_CLASSES[reasonMeta.tone].dot
                          }`}
                        />
                        {reasonMeta.label}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenGapEditor(gap)}
                        className="inline-flex items-center gap-1 rounded-full border border-dashed border-amber-500/45 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 transition hover:border-amber-400 hover:bg-amber-500/15"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        Tag why
                      </button>
                    )}
                  </div>

                  {reasonMeta && !isEditing && (
                    <button
                      type="button"
                      onClick={() => handleOpenGapEditor(gap)}
                      className="text-[11px] text-[#8b949e] hover:text-[#e6edf3]"
                    >
                      Edit
                    </button>
                  )}
                </div>

                {gap.log?.note && !isEditing && (
                  <p className="mt-1.5 text-xs text-[#c9d1d9]">
                    “{gap.log.note}”
                  </p>
                )}

                {isEditing && (
                  <div className="mt-2.5 border-t border-[#222a35] pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#c9d1d9]">
                        Tag {gap.days}d gap ({rangeText})
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingGapId(null)}
                        aria-label="Close gap editor"
                        className="rounded p-0.5 text-[#8b949e] hover:text-[#e6edf3]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                      maxLength={280}
                      placeholder="Optional short note..."
                      className="mt-2 w-full rounded-lg border border-[#26303d] bg-[#161b22] px-2.5 py-1.5 text-xs text-[#e6edf3] placeholder:text-[#6e7681] focus:border-amber-400/70 focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {STALL_REASONS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            onTagGap(analysis, gap, r.id, draftNote.trim());
                            setEditingGapId(null);
                            setDraftNote('');
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#26303d] bg-[#161b22] px-2.5 py-1 text-[11px] font-medium text-[#e6edf3] hover:border-[#48566a] hover:bg-[#1c2128]"
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              TONE_CLASSES[r.tone].dot
                            }`}
                          />
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
