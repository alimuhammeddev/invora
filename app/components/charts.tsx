"use client";

import { Table2, BarChart3 } from "lucide-react";
import { useId, useState } from "react";
import { formatCompactMoney, formatMoney } from "../../lib/format";
import { cn } from "./ui/primitives";

/* Colours come from the validated tokens in globals.css. */
const INVOICED = "var(--color-series-invoiced)";
const COLLECTED = "var(--color-series-collected)";

export type RevenuePoint = {
  key: string;
  label: string;
  fullLabel: string;
  invoiced: number;
  collected: number;
  invoiceCount: number;
  paidCount: number;
};

function niceMax(value: number) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
      <span
        className="h-2 w-2 rounded-[3px]"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

/** Grouped bars: amount invoiced and amount collected per period. */
export function RevenueChart({
  data,
  currency,
  height = 240,
}: {
  data: RevenuePoint[];
  currency: string;
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [view, setView] = useState<"chart" | "table">("chart");
  const titleId = useId();
  const max = niceMax(
    Math.max(...data.map((point) => Math.max(point.invoiced, point.collected)), 0),
  );
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ratio * max);
  const hasData = data.some((point) => point.invoiced > 0 || point.collected > 0);
  const activePoint = active === null ? null : data[active];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <LegendDot color={COLLECTED} label="Collected" />
          <LegendDot color={INVOICED} label="Invoiced" />
        </div>
        <button
          type="button"
          onClick={() => setView((value) => (value === "chart" ? "table" : "chart"))}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          {view === "chart" ? (
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {view === "chart" ? "View as table" : "View as chart"}
        </button>
      </div>

      {view === "table" ? (
        <div className="relative overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Invoiced and collected by period</caption>
            <thead className="border-b border-slate-100 text-xs text-slate-500">
              <tr>
                <th className="py-2 font-medium">Period</th>
                <th className="py-2 text-right font-medium">Invoiced</th>
                <th className="py-2 text-right font-medium">Collected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((point) => (
                <tr key={point.key}>
                  <td className="py-2 text-slate-600">{point.fullLabel}</td>
                  <td className="py-2 text-right tabular-nums text-ink">
                    {formatMoney(point.invoiced, currency)}
                  </td>
                  <td className="py-2 text-right tabular-nums text-ink">
                    {formatMoney(point.collected, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" style={{ height }}>
          <span id={titleId} className="sr-only">
            Invoiced and collected amounts in {currency}, by period. Use the
            table view for exact figures.
          </span>
          {/* Y axis + grid */}
          <div className="pointer-events-none absolute inset-0 bottom-6 left-0">
            {ticks.map((tick) => (
              <div
                key={tick}
                className="absolute inset-x-0 flex items-center gap-2"
                style={{ bottom: `${(tick / max) * 100}%` }}
              >
                <span className="w-12 shrink-0 -translate-y-px text-right text-10 tabular-nums text-slate-400">
                  {formatCompactMoney(tick, currency)}
                </span>
                <span
                  className={cn(
                    "h-px flex-1",
                    tick === 0 ? "bg-slate-200" : "bg-slate-100",
                  )}
                />
              </div>
            ))}
          </div>

          {/* Bars */}
          <div
            role="img"
            aria-labelledby={titleId}
            className="absolute inset-0 bottom-0 left-14 flex"
            onMouseLeave={() => setActive(null)}
          >
            {data.map((point, index) => (
              <div
                key={point.key}
                className="group relative flex h-full min-w-0 flex-1 flex-col"
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                tabIndex={0}
                aria-label={`${point.fullLabel}: invoiced ${formatMoney(point.invoiced, currency)}, collected ${formatMoney(point.collected, currency)}`}
              >
                <div
                  className={cn(
                    "relative flex flex-1 items-end justify-center gap-0.5 rounded-md px-[18%] transition-colors",
                    active === index && "bg-slate-50",
                  )}
                >
                  {(
                    [
                      ["collected", COLLECTED],
                      ["invoiced", INVOICED],
                    ] as const
                  ).map(([seriesKey, color]) => {
                    const value = point[seriesKey];
                    return (
                      <div
                        key={seriesKey}
                        className="w-full max-w-4 rounded-t-sm transition-[height,opacity] duration-500 ease-out"
                        style={{
                          height: value > 0 ? `max(3px, ${(value / max) * 100}%)` : 0,
                          backgroundColor: color,
                          opacity: active === null || active === index ? 1 : 0.45,
                        }}
                      />
                    );
                  })}
                </div>
                <span className="mt-2 h-4 truncate text-center text-10 text-slate-400">
                  {data.length > 8 && index % 2 === 1 ? "" : point.label}
                </span>
              </div>
            ))}

          {activePoint && active !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-48 animate-pop-in rounded-lg border border-slate-200 bg-white p-3 text-xs"
              style={{
                left: `${((active + 0.5) / data.length) * 100}%`,
                transform:
                  active > data.length / 2
                    ? "translateX(calc(-100% - 12px))"
                    : "translateX(12px)",
              }}
            >
              <p className="font-medium text-ink">{activePoint.fullLabel}</p>
              <dl className="mt-2 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <dt>
                    <LegendDot color={COLLECTED} label="Collected" />
                  </dt>
                  <dd className="font-medium tabular-nums text-ink">
                    {formatMoney(activePoint.collected, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt>
                    <LegendDot color={INVOICED} label="Invoiced" />
                  </dt>
                  <dd className="font-medium tabular-nums text-ink">
                    {formatMoney(activePoint.invoiced, currency)}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 border-t border-slate-100 pt-2 text-slate-500">
                {activePoint.invoiceCount} issued · {activePoint.paidCount} paid
              </p>
            </div>
          )}
          </div>

          {!hasData && (
            <div className="absolute inset-0 left-14 flex items-center justify-center">
              <p className="rounded-lg bg-white/90 px-3 py-1.5 text-xs text-slate-500">
                No {currency} activity in this period
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** A small line showing direction only; the card carries the figures. */
export function Sparkline({
  values,
  color = COLLECTED,
  className,
}: {
  values: number[];
  color?: string;
  className?: string;
}) {
  const gradientId = useId();
  if (values.length < 2 || values.every((value) => value === 0)) {
    return <div className={cn("h-8", className)} aria-hidden="true" />;
  }
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const points = values.map((value, index) => [
    (index / (values.length - 1)) * 100,
    30 - ((value - min) / range) * 26 - 2,
  ]);
  const line = points.map(([x, y]) => `${x},${y}`).join(" ");
  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("h-8 w-full overflow-visible", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.14" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,32 ${line} 100,32`} fill={`url(#${gradientId})`} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export type Segment = { label: string; value: number; color: string; detail?: string };

/** One horizontal bar split into labelled parts (part-to-whole). */
export function SegmentBar({
  segments,
  format,
}: {
  segments: Segment[];
  format: (value: number) => string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <div>
      <div
        role="img"
        aria-label={segments
          .map((segment) => `${segment.label} ${format(segment.value)}`)
          .join(", ")}
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100"
      >
        {total > 0 &&
          segments
            .filter((segment) => segment.value > 0)
            .map((segment) => (
              <div
                key={segment.label}
                className="h-full transition-[flex-grow] duration-500 first:rounded-l-full last:rounded-r-full"
                style={{ flexGrow: segment.value, backgroundColor: segment.color }}
              />
            ))}
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {segments.map((segment) => (
          <div key={segment.label}>
            <dt>
              <LegendDot color={segment.color} label={segment.label} />
            </dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
              {format(segment.value)}
            </dd>
            <dd className="text-xs tabular-nums text-slate-500">
              {total > 0 ? `${Math.round((segment.value / total) * 100)}%` : "0%"}
              {segment.detail ? ` · ${segment.detail}` : ""}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Ranked horizontal bars for a single measure. */
export function RankedBars({
  rows,
  format,
}: {
  rows: Array<{ key: string; label: string; value: number; detail?: string }>;
  format: (value: number) => string;
}) {
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.key} className="group">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-ink">{row.label}</span>
            <span className="shrink-0 tabular-nums text-slate-600">
              {format(row.value)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] duration-500 ease-out"
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
          {row.detail && (
            <p className="mt-1 text-xs text-slate-500">{row.detail}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
