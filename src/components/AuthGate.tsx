import { Play, Radar, ShieldCheck } from 'lucide-react';

interface AuthGateProps {
  onTryDemo: () => void;
  onGitHubClick: () => void;
  authNotice: string | null;
  authLoading?: boolean;
  firebaseReady: boolean;
}

function GitHubMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.26 5.67.42.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export function AuthGate({
  onTryDemo,
  onGitHubClick,
  authNotice,
  authLoading = false,
  firebaseReady,
}: AuthGateProps) {
  return (
    <div className="min-h-screen radar-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#26303d] bg-[#161b22]/95 p-6 shadow-2xl shadow-black/40 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Radar className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#e6edf3]">
              Build-Log Radar
            </h1>
            <p className="text-xs font-mono text-[#8b949e]">
              WHY PROJECTS STALL, NOT JUST GREEN SQUARES
            </p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#c9d1d9]">
          Spot public repos that went quiet for 4+ days, tag what stopped you in
          one tap, and see the real patterns behind your gaps.
        </p>

        <div className="mt-5 space-y-2.5 rounded-xl border border-[#26303d] bg-[#0d1117]/80 p-3.5 text-xs text-[#9da7b3]">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/15 font-mono text-[11px] font-semibold text-amber-300">
              1
            </span>
            <span>Flags public repos quiet for 4+ days (active in last 60d).</span>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-mono text-[11px] font-semibold text-emerald-300">
              2
            </span>
            <span>One-tap reason: Bug, Bored, Unclear next step, Waiting, No time, or Done.</span>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-[11px] font-semibold text-sky-300">
              3
            </span>
            <span>See bursts, gaps, top blockers, and your local commit hours.</span>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={onGitHubClick}
            disabled={authLoading}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-[#0d1117] transition hover:bg-amber-300 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <GitHubMark className="h-4 w-4" />
            {authLoading ? 'Connecting GitHub...' : 'Sign in with GitHub'}
          </button>

          <button
            type="button"
            onClick={onTryDemo}
            disabled={authLoading}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#303b4a] bg-[#0d1117] px-4 py-2.5 text-sm font-medium text-[#e6edf3] transition hover:border-[#48566a] hover:bg-[#1c2128] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Play className="h-4 w-4 fill-current text-amber-300" />
            Try demo (no login)
          </button>
        </div>

        {!firebaseReady && !authNotice && (
          <p className="mt-3 rounded-lg border border-[#26303d] bg-[#0d1117] px-3 py-2 text-[11px] text-[#8b949e]">
            Live GitHub sign-in uses Firebase Auth (<code className="text-[#c9d1d9]">.env.local</code>). Use{' '}
            <strong className="text-[#e6edf3]">Try demo</strong> anytime without setup.
          </p>
        )}

        {authNotice && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
          >
            {authNotice}
          </p>
        )}

        <div className="mt-4 flex items-center gap-2 text-[11px] text-[#8b949e]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Public repos only. Never requests the repo scope.</span>
        </div>
      </div>
    </div>
  );
}
