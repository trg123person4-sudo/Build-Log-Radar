import { useState } from 'react';
import { ExternalLink, GitCommitHorizontal } from 'lucide-react';
import type { ProjectTimelineAnalysis, StallReason } from '../types/radar';
import { formatRelativeDays, STALL_REASONS } from '../lib/radar';
import { TONE_CLASSES } from '../lib/reasonStyles';

interface RepoStallCardProps {
  analysis: ProjectTimelineAnalysis;
  onAnswer: (
    analysis: ProjectTimelineAnalysis,
    reason: StallReason,
    note: string
  ) => void;
}

export function RepoStallCard({ analysis, onAnswer }: RepoStallCardProps) {
  const [note, setNote] = useState('');
  const { repo, daysSinceLastCommit, totalCommitsInWindow } = analysis;

  return (
    <article className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4 transition hover:border-[#344152]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold text-[#e6edf3]">
              {repo.name}
            </h3>
            {repo.language && (
              <span className="rounded-md border border-[#26303d] bg-[#0d1117] px-2 py-0.5 font-mono text-[11px] text-[#8b949e]">
                {repo.language}
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8b949e]">
            <span className="font-mono font-medium text-amber-300">
              Quiet {daysSinceLastCommit ?? 0}d
            </span>
            <span>·</span>
            <span>{totalCommitsInWindow} commits in 60d</span>
            {repo.lastCommitAtMs && (
              <>
                <span>·</span>
                <span>Last {formatRelativeDays(daysSinceLastCommit)}</span>
              </>
            )}
          </p>
        </div>

        <a
          href={repo.htmlUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${repo.name} on GitHub`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#26303d] bg-[#0d1117] text-[#8b949e] transition hover:border-[#445164] hover:text-[#e6edf3]"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      {repo.lastCommitMessage && (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-[#212833] bg-[#0d1117]/75 px-2.5 py-1.5 text-xs text-[#9da7b3]">
          <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="truncate font-mono text-[11px]">
            {repo.lastCommitMessage}
          </span>
        </div>
      )}

      <div className="mt-3.5">
        <p className="text-xs font-medium text-[#c9d1d9]">
          What happened? <span className="text-[#8b949e]">(one tap)</span>
        </p>

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={280}
          placeholder="Optional note before tapping (e.g. stuck on auth)..."
          aria-label={`Optional note for ${repo.name}`}
          className="mt-2 w-full rounded-lg border border-[#26303d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3] placeholder:text-[#6e7681] focus:border-amber-400/70 focus:outline-none"
        />

        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STALL_REASONS.map((reason) => {
            const styles = TONE_CLASSES[reason.tone];
            return (
              <button
                key={reason.id}
                type="button"
                onClick={() => onAnswer(analysis, reason.id, note.trim())}
                className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#26303d] bg-[#0d1117] px-3 py-2 text-xs font-medium text-[#e6edf3] transition hover:border-[#48566a] hover:bg-[#1c2128] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${styles.dot}`} />
                <span className="truncate">{reason.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}
