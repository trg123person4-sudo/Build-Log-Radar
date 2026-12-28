import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';

interface AuthGateProps {
  onTryDemo: () => void;
  onGitHubClick: () => void;
  authNotice: string | null;
  authLoading?: boolean;
  firebaseReady: boolean;
}

export function AuthGate({
  onTryDemo,
  onGitHubClick,
  authNotice,
  authLoading = false,
  firebaseReady,
}: AuthGateProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-8">
      <div className={`w-full max-w-[440px] p-6 sm:p-8 ${UI_CARD}`}>
        <h1 className={UI_TEXT.title}>Build-Log Radar</h1>

        <p className={`mt-2 ${UI_TEXT.body}`}>
          See why your side projects stall — tag quiet repos in one tap and track
          what stops you.
        </p>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={onGitHubClick}
            disabled={authLoading}
            className={`w-full ${UI_CONTROL.primaryBtn} ${UI_CONTROL.focus}`}
          >
            {authLoading ? 'Connecting GitHub...' : 'Sign in with GitHub'}
          </button>

          <button
            type="button"
            onClick={onTryDemo}
            disabled={authLoading}
            className={`w-full ${UI_CONTROL.secondaryBtn} ${UI_CONTROL.focus}`}
          >
            Try demo
          </button>
        </div>

        {(authNotice || !firebaseReady) && (
          <p
            role={authNotice ? 'alert' : undefined}
            className={`mt-4 border-t border-line pt-3 ${UI_TEXT.detail} ${
              authNotice ? 'text-friction-text' : ''
            }`}
          >
            {authNotice ??
              'GitHub sign-in requires project keys in this deployment; Try demo works right away.'}
          </p>
        )}

        <p className={`mt-4 border-t border-line pt-3 ${UI_TEXT.detail}`}>
          Public projects only. Never requests private access.
        </p>
      </div>
    </div>
  );
}
