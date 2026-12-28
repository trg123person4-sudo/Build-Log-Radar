import { useState } from 'react';
import { MIN_COMMITS_FOR_HOUR_PATTERN } from '../lib/radar';
import { UI_CARD, UI_CONTROL, UI_TEXT } from '../styles/tokens';
import type { HourBucket } from '../types/radar';

interface CommitHoursChartProps {
  buckets: HourBucket[];
  totalCommits: number;
  hasEnoughCommits: boolean;
  peakHoursRange: string | null;
}

function formatHourRange(hour: number): string {
  const formatSingle = (h: number) => {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${suffix}`;
  };
  return `${formatSingle(hour)} – ${formatSingle((hour + 1) % 24)}`;
}

export function CommitHoursChart({
  buckets,
  totalCommits,
  hasEnoughCommits,
  peakHoursRange,
}: CommitHoursChartProps) {
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));

  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'Local';

  const activeBucket =
    selectedHour !== null
      ? buckets.find((b) => b.hour === selectedHour) ?? null
      : null;

  return (
    <section aria-labelledby="commit-hours-heading" className={UI_CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h2
          id="commit-hours-heading"
          className={`${UI_TEXT.body} font-semibold text-ink`}
        >
          Commit hours <span className="font-normal text-muted">({timeZone})</span>
        </h2>
        <span className={UI_TEXT.detail}>
          {totalCommits} {totalCommits === 1 ? 'commit' : 'commits'} / 60d
        </span>
      </div>

      <div className="px-4 py-4">
        {hasEnoughCommits && peakHoursRange ? (
          <p className={UI_TEXT.detail}>
            Usual window:{' '}
            <span className="font-semibold text-momentum-text">
              {peakHoursRange}
            </span>
          </p>
        ) : (
          <p className={UI_TEXT.detail}>
            {totalCommits === 0
              ? 'No commits recorded in the last 60 days.'
              : `${totalCommits} of ${MIN_COMMITS_FOR_HOUR_PATTERN} commits — need ${
                  MIN_COMMITS_FOR_HOUR_PATTERN - totalCommits
                } more before naming a usual commit window.`}
          </p>
        )}

        {/* Screen Time-inspired flat bar chart */}
        <div className="mt-4">
          <div className="flex h-24 items-end gap-1 border-b border-ink pb-1">
            {buckets.map((bucket) => {
              const heightPct =
                bucket.count === 0
                  ? 4
                  : Math.max(16, Math.round((bucket.count / maxCount) * 100));
              const isSelected = selectedHour === bucket.hour;

              return (
                <button
                  key={bucket.hour}
                  type="button"
                  onClick={() =>
                    setSelectedHour((prev) =>
                      prev === bucket.hour ? null : bucket.hour
                    )
                  }
                  aria-label={`${formatHourRange(bucket.hour)}: ${bucket.count} commits`}
                  className={`flex h-full flex-1 flex-col items-center justify-end ${UI_CONTROL.focus}`}
                >
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full transition-opacity ${
                      bucket.count === 0
                        ? 'bg-line'
                        : isSelected
                          ? 'bg-ink'
                          : 'bg-momentum hover:opacity-80'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className={`mt-2 flex items-center justify-between ${UI_TEXT.detail}`}>
            <span>12a</span>
            <span className="truncate px-2 text-ink">
              {activeBucket
                ? `${formatHourRange(activeBucket.hour)} · ${activeBucket.count} ${
                    activeBucket.count === 1 ? 'commit' : 'commits'
                  }`
                : 'Tap an hour bar for count'}
            </span>
            <span>11p</span>
          </div>
        </div>
      </div>
    </section>
  );
}
