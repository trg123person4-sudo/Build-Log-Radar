import type { ReasonMeta } from '../types/radar';

export const TONE_CLASSES: Record<
  ReasonMeta['tone'],
  { pill: string; chipActive: string; dot: string }
> = {
  rose: {
    pill: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    chipActive: 'bg-rose-500/25 text-rose-100 border-rose-400',
    dot: 'bg-rose-400',
  },
  violet: {
    pill: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    chipActive: 'bg-violet-500/25 text-violet-100 border-violet-400',
    dot: 'bg-violet-400',
  },
  amber: {
    pill: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    chipActive: 'bg-amber-500/25 text-amber-100 border-amber-400',
    dot: 'bg-amber-400',
  },
  sky: {
    pill: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    chipActive: 'bg-sky-500/25 text-sky-100 border-sky-400',
    dot: 'bg-sky-400',
  },
  slate: {
    pill: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
    chipActive: 'bg-slate-500/30 text-slate-100 border-slate-400',
    dot: 'bg-slate-400',
  },
  emerald: {
    pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    chipActive: 'bg-emerald-500/25 text-emerald-100 border-emerald-400',
    dot: 'bg-emerald-400',
  },
};
