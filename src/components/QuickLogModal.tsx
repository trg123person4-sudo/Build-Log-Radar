import { useState, type FormEvent } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from './ui/sheet';
import { STALL_REASONS } from '../lib/radar';
import { UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type { LogKind, RepoActivity, StallReason } from '../types/radar';

interface QuickLogModalProps {
  open: boolean;
  repos: RepoActivity[];
  onClose: () => void;
  onSubmit: (payload: {
    kind: Exclude<LogKind, 'stall'>;
    repoId: string | null;
    repoName: string | null;
    reason: StallReason | null;
    note: string;
  }) => void;
}

export function QuickLogModal({
  open,
  repos,
  onClose,
  onSubmit,
}: QuickLogModalProps) {
  const [kind, setKind] = useState<'blocker' | 'win'>('blocker');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('general');
  const [reason, setReason] = useState<StallReason | null>('unclear_next_step');
  const [note, setNote] = useState('');

  const blockerReasons = STALL_REASONS.filter((r) => r.id !== 'done');
  const canSubmit =
    kind === 'win'
      ? note.trim().length > 0
      : note.trim().length > 0 || reason !== null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const repo =
      selectedRepoId === 'general'
        ? null
        : repos.find((r) => r.repoId === selectedRepoId) ?? null;

    onSubmit({
      kind,
      repoId: repo?.repoId ?? null,
      repoName: repo?.name ?? null,
      reason: kind === 'blocker' ? reason : null,
      note: note.trim(),
    });

    setNote('');
    onClose();
  };

  return (
    <Sheet open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <SheetContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <SheetHeader>
            <div>
              <SheetTitle>Quick log</SheetTitle>
              <SheetDescription>
                Capture a blocker or win in seconds.
              </SheetDescription>
            </div>
          </SheetHeader>

          {/* Blocker or Win switch */}
          <div
            role="group"
            aria-label="Entry type"
            className="grid grid-cols-2 gap-2"
          >
            <button
              type="button"
              aria-pressed={kind === 'blocker'}
              onClick={() => setKind('blocker')}
              className={`min-h-[44px] rounded-[2px] border border-ink text-[15px] font-semibold transition-colors motion-reduce:transition-none ${
                UI_CONTROL.focus
              } ${
                kind === 'blocker'
                  ? 'bg-friction text-ink'
                  : 'bg-surface text-ink hover:bg-bg'
              }`}
            >
              Blocker
            </button>
            <button
              type="button"
              aria-pressed={kind === 'win'}
              onClick={() => setKind('win')}
              className={`min-h-[44px] rounded-[2px] border border-ink text-[15px] font-semibold transition-colors motion-reduce:transition-none ${
                UI_CONTROL.focus
              } ${
                kind === 'win'
                  ? 'bg-momentum text-ink'
                  : 'bg-surface text-ink hover:bg-bg'
              }`}
            >
              Win
            </button>
          </div>

          {/* Project dropdown (shadcn Select) */}
          <div className="space-y-1.5">
            <label htmlFor="quick-log-project" className={UI_TEXT.detail}>
              Project
            </label>
            <Select value={selectedRepoId} onValueChange={setSelectedRepoId}>
              <SelectTrigger id="quick-log-project">
                <SelectValue placeholder="General" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="general">General</SelectItem>
                {repos.map((repo) => (
                  <SelectItem key={repo.repoId} value={repo.repoId}>
                    {repo.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Reason buttons (ink outline only) */}
          {kind === 'blocker' && (
            <div className="space-y-2">
              <span className={`block ${UI_TEXT.detail}`}>Reason</span>
              <div className="flex flex-wrap gap-2">
                {blockerReasons.map((item) => {
                  const active = reason === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setReason(active ? null : item.id)}
                      className={`min-h-[44px] rounded-[2px] border border-ink px-3.5 text-[13px] font-medium transition-colors motion-reduce:transition-none ${
                        UI_CONTROL.focus
                      } ${
                        active
                          ? 'bg-ink text-surface'
                          : 'bg-surface text-ink hover:bg-bg'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Note field */}
          <div className="space-y-1.5">
            <label htmlFor="quick-log-note" className={UI_TEXT.detail}>
              {kind === 'win' ? 'What shipped or worked?' : 'Note (optional)'}
            </label>
            <textarea
              id="quick-log-note"
              rows={3}
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && canSubmit) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={280}
              placeholder={
                kind === 'win'
                  ? 'Shipped OAuth popup fix'
                  : 'Stuck on local proxy header'
              }
              className={`${UI_CONTROL.input} min-h-[84px] resize-none py-2.5 text-[15px] leading-[1.45]`}
            />
            <p className={`text-right ${UI_TEXT.detail}`}>
              {note.length}/280
            </p>
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className={`w-full ${UI_CONTROL.primaryBtn} ${UI_CONTROL.focus}`}
          >
            Save
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
