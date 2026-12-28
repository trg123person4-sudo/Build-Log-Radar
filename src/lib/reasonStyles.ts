import type { ReasonMeta } from '../types/radar';

const INK_OUTLINE_STYLE = {
  pill: 'border-ink bg-surface text-ink',
  chipActive: 'border-ink bg-ink text-surface',
  dot: 'bg-ink',
};

export const TONE_CLASSES: Record<
  ReasonMeta['tone'],
  { pill: string; chipActive: string; dot: string }
> = {
  rose: INK_OUTLINE_STYLE,
  violet: INK_OUTLINE_STYLE,
  amber: INK_OUTLINE_STYLE,
  sky: INK_OUTLINE_STYLE,
  slate: INK_OUTLINE_STYLE,
  emerald: INK_OUTLINE_STYLE,
};
