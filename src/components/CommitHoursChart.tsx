import { useState } from 'react';
import { Clock } from 'lucide-react';
import type { HourBucket } from '../types/radar';
import { MIN_COMMITS_FOR_HOUR_PATTERN } from '../lib/radar';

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

  const topSingleHours = hasEnoughCommits
    ? [...buckets]
        .filter((b) => b.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3)
    : [];

  return (
    <section className="rounded-2xl border border-[#26303d] bg-[#161b22] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-[#e6edf3]">
            Commit Hours <span className="font-normal text-[#8b949e]">({timeZone})</span>
          </h2>
        </div>
        <span className="font-mono text-[11px] text-[#8b949e]">
          {totalCommits} {totalCommits === 1 ? 'commit' : 'commits'} / 60d
        </span>
      </div>

      {hasEnoughCommits && peakHoursRange ? (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[#c9d1d9]">
            Most commits fall in{' '}
            <span className="font-mono font-medium text-emerald-300">
              {peakHoursRange}
            </span>{' '}
            local time.
          </p>
          {topSingleHours.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topSingleHours.map((b) => (
                <button
                  key={b.hour}
                  type="button"
                  onClick={() => setSelectedHour(b.hour)}
                  className="rounded-md border border-[#26303d] bg-[#0d1117] px-2 py-0.5 font-mono text-[10px] text-[#9da7b3] hover:border-emerald-500/40 hover:text-emerald-300"
                >
                  {b.label}: {b.count}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="mt-1.5 text-xs text-[#8b949e]">
          {totalCommits === 0
            ? 'No commits recorded in the last 60 days.'
            : `${totalCommits}/${MIN_COMMITS_FOR_HOUR_PATTERN} commits — need ${
                MIN_COMMITS_FOR_HOUR_PATTERN - totalCommits
              } more before calling out usual commit hours.`}
        </p>
      )}

      <div className="mt-3.5 rounded-xl border border-[#222a35] bg-[#0d1117] px-2.5 pb-2 pt-3">
        <div className="flex h-24 items-end gap-1">
          {buckets.map((bucket) => {
            const heightPct =
              bucket.count === 0
                ? 5
                : Math.max(16, Math.round((bucket.count / maxCount) * 100));
            const isPeak = bucket.count > 0 && bucket.count >= maxCount * 0.7;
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
                className="group flex h-full flex-1 flex-col items-center justify-end focus-visible:outline-none"
              >
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-t-sm transition ${
                    isSelected
                      ? 'bg-amber-300 ring-1 ring-amber-200'
                      : bucket.count === 0
                        ? 'bg-[#1c2128] group-hover:bg-[#2a323e]'
                        : isPeak
                          ? 'bg-emerald-400 group-hover:bg-emerald-300'
                          : 'bg-emerald-500/55 group-hover:bg-emerald-400/80'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#6e7681]">
          <span>12a</span>
          <span className="truncate px-2 text-[#9da7b3]">
            {activeBucket
              ? `${formatHourRange(activeBucket.hour)} · ${activeBucket.count} ${
                  activeBucket.count === 1 ? 'commit' : 'commits'
                }`
              : 'Tap an hour bar to inspect count'}
          </span>
          <span>11p</span>
        </div>
      </div>
    </section>
  );
}
