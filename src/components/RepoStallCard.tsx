import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from './ui/collapsible';
import { STALL_REASONS } from '../lib/radar';
import { UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type { ProjectTimelineAnalysis, StallReason } from '../types/radar';

interface RepoStallCardProps {
  analysis: ProjectTimelineAnalysis;
  isOpen: boolean;
  onToggle: (nextOpen: boolean) => void;
  onAnswer: (
    analysis: ProjectTimelineAnalysis,
    reason: StallReason,
    note: string
  ) => void;
}

export function RepoStallCard({
  analysis,
  isOpen,
  onToggle,
  onAnswer,
}: RepoStallCardProps) {
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState('');
  const { repo, daysSinceLastCommit, totalCommitsInWindow } = analysis;

  return (
    <Collapsible open={isOpen} onOpenChange={onToggle} className="px-4">
      <CollapsibleTrigger asChild>
        <button
          type="button"
          aria-label={`${repo.name}, needs answer, ${daysSinceLastCommit ?? 0} days quiet`}
          className={`flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-bg/40 motion-reduce:transition-none ${UI_CONTROL.focus}`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 rounded-[2px] bg-friction px-1.5 py-0.5 text-[13px] font-medium leading-none text-ink">
              Quiet {daysSinceLastCommit ?? 0}d
            </span>
            <span
              className={`${UI_TEXT.body} min-w-0 truncate font-semibold text-ink`}
              title={repo.name}
            >
              {repo.name}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className={UI_TEXT.detail}>
              {totalCommitsInWindow} commits
            </span>
            {isOpen ? (
              <ChevronUp className="h-4 w-4 text-ink" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted" aria-hidden="true" />
            )}
          </div>
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="pb-6 pt-1">
        {repo.name.length > 28 && (
          <p className={`${UI_TEXT.detail} mb-2 break-all text-muted`}>
            {repo.name}
          </p>
        )}

        {repo.lastCommitMessage && (
          <p className={`${UI_TEXT.detail} mb-4 truncate`}>
            Last commit: {repo.lastCommitMessage}
          </p>
        )}

        <p className={`${UI_TEXT.detail} font-medium text-ink`}>
          What happened?
        </p>

        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STALL_REASONS.map((reason) => (
            <button
              key={reason.id}
              type="button"
              onClick={() => onAnswer(analysis, reason.id, note.trim())}
              className={`${UI_CONTROL.chipBtn} ${UI_CONTROL.focus}`}
            >
              {reason.label}
            </button>
          ))}
        </div>

        {showNote ? (
          <div className="mt-3">
            <label htmlFor={`note-${repo.repoId}`} className="sr-only">
              Optional note for {repo.name}
            </label>
            <textarea
              id={`note-${repo.repoId}`}
              rows={3}
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={280}
              placeholder="Optional note before tapping a reason..."
              className={`${UI_CONTROL.input} min-h-[84px] resize-none py-2.5 text-[15px] leading-[1.45]`}
            />
            <div className="mt-1 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setNote('');
                  setShowNote(false);
                }}
                className={`inline-flex min-h-[44px] items-center ${UI_TEXT.detail} underline underline-offset-4 transition-colors hover:text-ink motion-reduce:transition-none ${UI_CONTROL.focus}`}
              >
                Hide note
              </button>
              <p className={UI_TEXT.detail}>{note.length}/280</p>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowNote(true)}
            className={`mt-2 inline-flex min-h-[44px] items-center ${UI_TEXT.detail} underline underline-offset-4 transition-colors hover:text-ink motion-reduce:transition-none ${UI_CONTROL.focus}`}
          >
            Add note
          </button>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
