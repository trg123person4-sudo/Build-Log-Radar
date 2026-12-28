export const UI_TEXT = {
  title: 'text-[22px] font-semibold leading-[1.25] tracking-[-0.01em] text-ink tabular-nums',
  body: 'text-[15px] leading-[1.5] text-ink tabular-nums',
  detail: 'text-[13px] leading-[1.45] text-muted tabular-nums',
} as const;

export const UI_CARD =
  'rounded-[2px] border border-ink bg-surface';

export const UI_CONTROL = {
  focus:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
  focusBg:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
  primaryBtn:
    'inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-ink px-4 text-[15px] font-semibold text-surface transition-opacity hover:opacity-90 active:opacity-80 disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none',
  secondaryBtn:
    'inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-ink bg-surface px-4 text-[15px] font-medium text-ink transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none',
  chipBtn:
    'inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-ink bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-bg active:bg-bg disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none',
  tag:
    'inline-flex items-center rounded-[2px] border border-ink bg-surface px-2 py-0.5 text-[13px] font-medium text-ink',
  input:
    'min-h-[44px] w-full rounded-[2px] border border-ink bg-surface px-3 text-[15px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ink focus:ring-offset-1 focus:ring-offset-surface',
} as const;
