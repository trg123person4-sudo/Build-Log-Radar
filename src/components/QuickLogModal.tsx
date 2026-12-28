import { useEffect, useState, type FormEvent } from 'react';
import { Flame, Trophy, X } from 'lucide-react';
import type { LogKind, RepoActivity, StallReason } from '../types/radar';
import { STALL_REASONS } from '../lib/radar';
import { TONE_CLASSES } from '../lib/reasonStyles';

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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-log-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-2xl border border-[#303b4a] bg-[#161b22] p-5 shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="quick-log-title" className="text-base font-semibold text-[#e6edf3]">
            Quick Log <span className="font-mono text-xs text-[#8b949e]">&lt;10s</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick log"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8b949e] hover:bg-[#1c2128] hover:text-[#e6edf3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Kind Switch */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#26303d] bg-[#0d1117] p-1">
          <button
            type="button"
            onClick={() => setKind('blocker')}
            className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition ${
              kind === 'blocker'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                : 'text-[#8b949e] hover:text-[#e6edf3]'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Blocker
          </button>
          <button
            type="button"
            onClick={() => setKind('win')}
            className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition ${
              kind === 'win'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'text-[#8b949e] hover:text-[#e6edf3]'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Win
          </button>
        </div>

        {/* Repo Chips */}
        <div className="mt-4">
          <label className="block text-[11px] font-medium text-[#8b949e]">
            Project (optional)
          </label>
          <div className="mt-1.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => setSelectedRepoId('general')}
              className={`shrink-0 rounded-full border px-3 py-1.5 font-mono text-[11px] transition ${
                selectedRepoId === 'general'
                  ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                  : 'border-[#26303d] bg-[#0d1117] text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              General
            </button>
            {repos.map((repo) => (
              <button
                key={repo.repoId}
                type="button"
                onClick={() => setSelectedRepoId(repo.repoId)}
                className={`shrink-0 rounded-full border px-3 py-1.5 font-mono text-[11px] transition ${
                  selectedRepoId === repo.repoId
                    ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                    : 'border-[#26303d] bg-[#0d1117] text-[#8b949e] hover:text-[#e6edf3]'
                }`}
              >
                {repo.name}
              </button>
            ))}
          </div>
        </div>

        {/* Reason Chips for Blockers */}
        {kind === 'blocker' && (
          <div className="mt-3.5">
            <label className="block text-[11px] font-medium text-[#8b949e]">
              Reason
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {blockerReasons.map((item) => {
                const active = reason === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setReason(active ? null : item.id)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? TONE_CLASSES[item.tone].chipActive
                        : 'border-[#26303d] bg-[#0d1117] text-[#c9d1d9] hover:border-[#48566a]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        TONE_CLASSES[item.tone].dot
                      }`}
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Note */}
        <div className="mt-3.5">
          <label
            htmlFor="quick-log-note"
            className="block text-[11px] font-medium text-[#8b949e]"
          >
            {kind === 'win' ? 'What shipped or worked?' : 'Short note (optional)'}
          </label>
          <input
            id="quick-log-note"
            type="text"
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={280}
            placeholder={
              kind === 'win'
                ? 'e.g. Shipped OAuth popup fix in 20 mins'
                : 'e.g. Stuck on CORS header in local proxy'
            }
            className="mt-1.5 w-full rounded-xl border border-[#26303d] bg-[#0d1117] px-3 py-2.5 text-sm text-[#e6edf3] placeholder:text-[#6e7681] focus:border-amber-400/70 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="mt-4 min-h-[44px] w-full rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-[#0d1117] transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Save {kind === 'win' ? 'Win' : 'Blocker'}
        </button>
      </form>
    </div>
  );
}
