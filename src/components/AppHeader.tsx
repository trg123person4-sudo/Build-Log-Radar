import { Menu, Minus, Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { MAX_THRESHOLD_DAYS, MIN_THRESHOLD_DAYS } from '../lib/radar';
import { UI_CONTROL, UI_TEXT } from '../styles/tokens';

export type AppTab = 'radar' | 'timelines' | 'dashboard';

interface AppHeaderProps {
  activeTab: AppTab;
  unansweredCount: number;
  inDemo: boolean;
  isAuthenticatedMode: boolean;
  username: string;
  lastSyncedLabel: string;
  syncLoading: boolean;
  syncFailed: boolean;
  thresholdDays: number;
  includeForks: boolean;
  authLoading: boolean;
  onChangeTab: (tab: AppTab) => void;
  onOpenQuickLog: () => void;
  onThresholdChange: (nextRaw: number) => void;
  onToggleForks: (next: boolean) => void;
  onSyncNow: () => void;
  onReconnectGitHub: () => void;
  onSignOut: () => void;
  onResetDemo: () => void;
  onExitDemo: () => void;
}

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'radar', label: 'Radar' },
  { id: 'timelines', label: 'Timelines' },
  { id: 'dashboard', label: 'Dashboard' },
];

export function AppHeader({
  activeTab,
  unansweredCount,
  inDemo,
  isAuthenticatedMode,
  username,
  lastSyncedLabel,
  syncLoading,
  syncFailed,
  thresholdDays,
  includeForks,
  authLoading,
  onChangeTab,
  onOpenQuickLog,
  onThresholdChange,
  onToggleForks,
  onSyncNow,
  onReconnectGitHub,
  onSignOut,
  onResetDemo,
  onExitDemo,
}: AppHeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-ink bg-surface">
        <div className="mx-auto flex min-h-[60px] max-w-[720px] items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`${UI_TEXT.body} truncate font-semibold text-ink`}>
              Build-Log Radar
            </span>
            {inDemo && (
              <span className="shrink-0 rounded-[2px] border border-ink px-1.5 py-0.5 text-[13px] leading-none text-ink">
                Demo
              </span>
            )}
          </div>

          {/* Desktop Top Tabs */}
          <nav
            aria-label="Primary views"
            className="hidden items-center gap-1 sm:flex"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const needsAnswer = tab.id === 'radar' && unansweredCount > 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative inline-flex min-h-[44px] items-center gap-1.5 px-3 text-[13px] font-medium transition-colors motion-reduce:transition-none ${
                    UI_CONTROL.focus
                  } ${
                    isActive
                      ? 'font-semibold text-ink'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  {needsAnswer && (
                    <span
                      aria-label={`${unansweredCount} needing an answer`}
                      className="inline-flex items-center gap-1 rounded-[2px] bg-friction px-1.5 py-0.5 text-[13px] font-semibold leading-none text-ink tabular-nums"
                    >
                      {unansweredCount}
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-[2px] bg-ink"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Actions: Log + Menu */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenQuickLog}
              className={`inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-ink px-4 text-[13px] font-semibold text-surface transition-opacity hover:opacity-90 motion-reduce:transition-none ${UI_CONTROL.focus}`}
            >
              Log
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open menu"
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-[2px] border border-ink bg-surface text-ink transition-colors hover:bg-bg motion-reduce:transition-none ${UI_CONTROL.focus}`}
                >
                  <Menu className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <div className="text-[15px] font-semibold text-ink">
                    @{username}
                  </div>
                  <div className="text-[13px] font-normal text-muted">
                    {inDemo ? 'Sample 60-day logbook' : lastSyncedLabel}
                  </div>
                </DropdownMenuLabel>

                <DropdownMenuSeparator />

                <div className="flex items-center justify-between gap-3 px-3 py-1.5">
                  <span className="text-[13px] font-medium text-ink">
                    Quiet days
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease quiet days"
                      disabled={thresholdDays <= MIN_THRESHOLD_DAYS}
                      onClick={() => onThresholdChange(thresholdDays - 1)}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-[2px] border border-ink bg-surface text-ink transition-colors hover:bg-bg disabled:opacity-40 ${UI_CONTROL.focus}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[2.5rem] text-center text-[13px] font-semibold text-ink tabular-nums">
                      {thresholdDays}d
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quiet days"
                      disabled={thresholdDays >= MAX_THRESHOLD_DAYS}
                      onClick={() => onThresholdChange(thresholdDays + 1)}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-[2px] border border-ink bg-surface text-ink transition-colors hover:bg-bg disabled:opacity-40 ${UI_CONTROL.focus}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isAuthenticatedMode && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuCheckboxItem
                      checked={includeForks}
                      onCheckedChange={(checked) =>
                        onToggleForks(Boolean(checked))
                      }
                    >
                      Include forked projects
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuItem
                      disabled={syncLoading}
                      onSelect={onSyncNow}
                    >
                      {syncLoading ? 'Checking GitHub...' : 'Sync GitHub now'}
                    </DropdownMenuItem>
                    {syncFailed && (
                      <DropdownMenuItem
                        disabled={authLoading}
                        onSelect={onReconnectGitHub}
                      >
                        Reconnect GitHub
                      </DropdownMenuItem>
                    )}
                  </>
                )}

                <DropdownMenuSeparator />

                {inDemo ? (
                  <>
                    <DropdownMenuItem onSelect={onResetDemo}>
                      Reset demo
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={onExitDemo}>
                      Exit demo
                    </DropdownMenuItem>
                  </>
                ) : (
                  <DropdownMenuItem onSelect={onSignOut}>
                    Sign out
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Phone Bottom Tabs */}
      <nav
        aria-label="Mobile views"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-surface sm:hidden"
      >
        <div className="mx-auto grid max-w-[720px] grid-cols-3 divide-x divide-line">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const needsAnswer = tab.id === 'radar' && unansweredCount > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[56px] items-center justify-center gap-1.5 text-[13px] transition-colors motion-reduce:transition-none ${
                  UI_CONTROL.focus
                } ${isActive ? 'font-semibold text-ink' : 'font-medium text-muted'}`}
              >
                <span>{tab.label}</span>
                {needsAnswer && (
                  <span
                    aria-label={`${unansweredCount} needing an answer`}
                    className="inline-flex items-center rounded-[2px] bg-friction px-1.5 py-0.5 text-[13px] font-semibold leading-none text-ink tabular-nums"
                  >
                    {unansweredCount}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2px] bg-ink"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
