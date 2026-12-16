import { formatCurrencyAmount } from "./currency";

/** Parses a yyyy-mm-dd string as a local date. */
export function parseIsoDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const longDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

export function formatDate(
  value: string | Date | undefined,
  style: "short" | "long" | "dayMonth" = "short",
) {
  if (!value) return "—";
  const date = typeof value === "string" ? parseIsoDate(value) : value;
  if (!date) return "—";
  const formatter =
    style === "long" ? longDate : style === "dayMonth" ? dayMonth : shortDate;
  return formatter.format(date);
}

const dayMs = 86_400_000;

export function daysBetween(from: Date, to: Date) {
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end - start) / dayMs);
}

/** "Due in 3 days", "Due today", "4 days overdue". */
export function describeDue(dueOn: string, now = new Date()) {
  const due = parseIsoDate(dueOn);
  if (!due) return "";
  const days = daysBetween(now, due);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days > 1) return `Due in ${days} days`;
  if (days === -1) return "1 day overdue";
  return `${-days} days overdue`;
}

export function timeAgo(date: Date | undefined, now = new Date()) {
  if (!date) return "Just now";
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
  if (seconds < 45) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date);
}

export function formatMoney(amount: number, currency: string) {
  return formatCurrencyAmount(amount, currency);
}

/** Compact money for chart axes: ₦1.2M, $850K. */
export function formatCompactMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

export function plural(count: number, word: string, pluralWord = `${word}s`) {
  return `${count} ${count === 1 ? word : pluralWord}`;
}

/** "₦250,000 · $1,200" for totals kept per currency; "—" when empty. */
export function formatMoneyMap(totals: Record<string, number>, empty = "—") {
  const entries = Object.entries(totals).filter(([, amount]) => amount > 0);
  if (!entries.length) return empty;
  return entries
    .sort((first, second) => second[1] - first[1])
    .map(([currency, amount]) => formatCurrencyAmount(amount, currency))
    .join(" · ");
}
