import { normalizeClientName } from "./clients";
import { daysBetween, parseIsoDate } from "./format";
import type { InvoiceRecord } from "./invoices";

/* All figures here are computed from the user's own invoices. Totals are kept
   per currency: amounts in different currencies are never added together. */

export type Granularity = "week" | "month" | "year";

export function issueDate(invoice: InvoiceRecord) {
  return parseIsoDate(invoice.issuedOn);
}

/**
 * When the money arrived. Invoices marked paid since payment dates were
 * recorded carry `paidAt`; older ones fall back to the issue date.
 */
export function paymentDate(invoice: InvoiceRecord) {
  if (invoice.status !== "paid") return null;
  return invoice.paidAt?.toDate() ?? issueDate(invoice);
}

/** Currencies ordered by how many invoices use them. */
export function currenciesByUse(invoices: InvoiceRecord[]) {
  const counts = new Map<string, number>();
  for (const invoice of invoices) {
    counts.set(invoice.currency, (counts.get(invoice.currency) ?? 0) + 1);
  }
  return [...counts]
    .sort((first, second) => second[1] - first[1])
    .map(([currency]) => currency);
}

export function sumAmounts(invoices: InvoiceRecord[]) {
  return invoices.reduce((total, invoice) => total + invoice.amount, 0);
}

function startOfWeek(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - ((date.getDay() + 6) % 7),
  );
}

function bucketStart(date: Date, granularity: Granularity) {
  if (granularity === "week") return startOfWeek(date);
  if (granularity === "month")
    return new Date(date.getFullYear(), date.getMonth(), 1);
  return new Date(date.getFullYear(), 0, 1);
}

function shiftBucket(date: Date, granularity: Granularity, steps: number) {
  if (granularity === "week")
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7 * steps);
  if (granularity === "month")
    return new Date(date.getFullYear(), date.getMonth() + steps, 1);
  return new Date(date.getFullYear() + steps, 0, 1);
}

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short" });
const monthYearLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const weekLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

export type SeriesBucket = {
  key: string;
  label: string;
  fullLabel: string;
  start: Date;
  end: Date;
  invoiced: number;
  collected: number;
  invoiceCount: number;
  paidCount: number;
};

/** Invoiced (by issue date) and collected (by payment date) per period. */
export function revenueSeries(
  invoices: InvoiceRecord[],
  currency: string,
  granularity: Granularity,
  count: number,
  now = new Date(),
): SeriesBucket[] {
  const last = bucketStart(now, granularity);
  const buckets: SeriesBucket[] = Array.from({ length: count }, (_, index) => {
    const start = shiftBucket(last, granularity, index - count + 1);
    const end = shiftBucket(start, granularity, 1);
    const label =
      granularity === "week"
        ? weekLabel.format(start)
        : granularity === "month"
          ? monthLabel.format(start)
          : String(start.getFullYear());
    const fullLabel =
      granularity === "week"
        ? `Week of ${weekLabel.format(start)} ${start.getFullYear()}`
        : granularity === "month"
          ? monthYearLabel.format(start)
          : String(start.getFullYear());
    return {
      key: start.toISOString(),
      label,
      fullLabel,
      start,
      end,
      invoiced: 0,
      collected: 0,
      invoiceCount: 0,
      paidCount: 0,
    };
  });

  const find = (date: Date | null) =>
    date ? buckets.find((bucket) => date >= bucket.start && date < bucket.end) : undefined;

  for (const invoice of invoices) {
    if (invoice.currency !== currency) continue;
    const issued = find(issueDate(invoice));
    if (issued) {
      issued.invoiced += invoice.amount;
      issued.invoiceCount += 1;
    }
    const paid = find(paymentDate(invoice));
    if (paid) {
      paid.collected += invoice.amount;
      paid.paidCount += 1;
    }
  }
  return buckets;
}

/** Percentage change, or null when there is no earlier figure to compare. */
export function percentChange(current: number, previous: number) {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export type WindowComparison = {
  current: number;
  previous: number;
  change: number | null;
};

/**
 * Compares the last `days` days with the `days` before them.
 * `pick` returns the amount and the date that places an invoice in time.
 */
export function compareWindows(
  invoices: InvoiceRecord[],
  days: number,
  pick: (invoice: InvoiceRecord) => { date: Date | null; amount: number } | null,
  now = new Date(),
): WindowComparison {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const currentStart = new Date(today);
  currentStart.setDate(currentStart.getDate() - days);
  const previousStart = new Date(currentStart);
  previousStart.setDate(previousStart.getDate() - days);

  let current = 0;
  let previous = 0;
  for (const invoice of invoices) {
    const picked = pick(invoice);
    if (!picked?.date) continue;
    if (picked.date >= currentStart && picked.date < today) current += picked.amount;
    else if (picked.date >= previousStart && picked.date < currentStart)
      previous += picked.amount;
  }
  return { current, previous, change: percentChange(current, previous) };
}

export type ClientRanking = {
  name: string;
  invoiced: number;
  paid: number;
  outstanding: number;
  count: number;
};

export function topClients(
  invoices: InvoiceRecord[],
  currency: string,
  limit = 5,
): ClientRanking[] {
  const byName = new Map<string, ClientRanking>();
  for (const invoice of invoices) {
    if (invoice.currency !== currency) continue;
    const key = normalizeClientName(invoice.client);
    if (!key) continue;
    const entry = byName.get(key) ?? {
      name: invoice.client.trim(),
      invoiced: 0,
      paid: 0,
      outstanding: 0,
      count: 0,
    };
    entry.invoiced += invoice.amount;
    entry.count += 1;
    if (invoice.status === "paid") entry.paid += invoice.amount;
    else entry.outstanding += invoice.amount;
    byName.set(key, entry);
  }
  return [...byName.values()]
    .sort((first, second) => second.invoiced - first.invoiced)
    .slice(0, limit);
}

export type PaymentPerformance = {
  /** Paid invoices with a recorded payment date. */
  timed: number;
  onTime: number;
  late: number;
  averageDaysToPay: number | null;
};

/** Only invoices with a recorded payment date can say whether they were late. */
export function paymentPerformance(invoices: InvoiceRecord[]): PaymentPerformance {
  let onTime = 0;
  let late = 0;
  let totalDays = 0;
  for (const invoice of invoices) {
    if (invoice.status !== "paid" || !invoice.paidAt) continue;
    const paid = invoice.paidAt.toDate();
    const due = parseIsoDate(invoice.dueOn);
    const issued = issueDate(invoice);
    if (due && daysBetween(due, paid) > 0) late += 1;
    else onTime += 1;
    if (issued) totalDays += Math.max(0, daysBetween(issued, paid));
  }
  const timed = onTime + late;
  return {
    timed,
    onTime,
    late,
    averageDaysToPay: timed ? totalDays / timed : null,
  };
}
