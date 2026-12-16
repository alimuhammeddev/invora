"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock3,
  FileText,
  FilePlus2,
  Plus,
  Sparkles,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  compareWindows,
  paymentDate,
  revenueSeries,
  sumAmounts,
  topClients,
  type Granularity,
} from "../../lib/analytics";
import {
  describeDue,
  formatDate,
  formatMoney,
  plural,
  timeAgo,
} from "../../lib/format";
import type { InvoiceRecord } from "../../lib/invoices";
import BusinessMark from "../components/BusinessMark";
import { RankedBars, RevenueChart, Sparkline } from "../components/charts";
import {
  ButtonLink,
  Card,
  CardHeader,
  EmptyState,
  ErrorNotice,
  Segmented,
  StatusBadge,
  Trend,
  cn,
} from "../components/ui/primitives";
import {
  CurrencyPicker,
  PageSkeleton,
  RowMenu,
  ScopeToggle,
  useReportingCurrency,
} from "./components/shared";
import { notificationIcon } from "./notifications-page/appearance";
import { useInvoiceActions } from "./invoices/components/useInvoiceActions";
import { useWorkspace } from "./workspace";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const fullDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    const first = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);
  return now;
}

function KpiCard({
  label,
  icon: Icon,
  value,
  sub,
  footer,
  href,
  spark,
  sparkColor,
  tone = "default",
}: {
  label: string;
  icon: LucideIcon;
  value: string;
  sub: string;
  footer: ReactNode;
  href: string;
  spark?: number[];
  sparkColor?: string;
  tone?: "default" | "warning" | "danger" | "good";
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-xl border border-slate-200/80 bg-white p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-13 font-medium text-slate-500">{label}</p>
        <span
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-md",
            tone === "default" && "bg-brand-50 text-brand-600",
            tone === "good" && "bg-emerald-50 text-emerald-600",
            tone === "warning" && "bg-amber-50 text-amber-600",
            tone === "danger" && "bg-rose-50 text-rose-600",
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 truncate text-26 font-semibold leading-tight tracking-[-0.02em] tabular-nums text-ink">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
      {spark && <Sparkline values={spark} color={sparkColor} className="mt-3" />}
      <div className="h-4" />
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        {footer}
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-brand-600" />
      </div>
    </Link>
  );
}

const quickActions: Array<{
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}> = [
  {
    label: "New invoice",
    description: "Start from a blank invoice",
    href: "/dashboard/invoices/new",
    icon: FilePlus2,
  },
  {
    label: "Draft with AI",
    description: "Describe the work in plain words",
    href: "/dashboard/invoices/new?assistant=1",
    icon: Sparkles,
  },
  {
    label: "Add client",
    description: "Save contact details for reuse",
    href: "/dashboard/clients?new=1",
    icon: UserPlus,
  },
  {
    label: "Business profile",
    description: "Logos, colours and payment details",
    href: "/dashboard/settings-page?section=businesses",
    icon: Building2,
  },
];

/** One line on where things stand, from the same figures as the cards below. */
function StatusLine({
  hasInvoices,
  open,
  overdue,
  nextDue,
  currency,
  now,
}: {
  hasInvoices: boolean;
  open: InvoiceRecord[];
  overdue: InvoiceRecord[];
  nextDue?: { dueOn: string };
  currency: string;
  now: Date | null;
}) {
  let tone: "neutral" | "good" | "warning" | "danger" = "neutral";
  let text: ReactNode = "Create your first invoice and your figures will appear here.";
  if (hasInvoices && overdue.length) {
    tone = "danger";
    text = (
      <>
        <span className="font-semibold text-ink tabular-nums">
          {formatMoney(sumAmounts(overdue), currency)}
        </span>{" "}
        is overdue across {plural(overdue.length, "invoice")}. A quick follow-up
        usually gets it paid.
      </>
    );
  } else if (hasInvoices && open.length) {
    tone = "warning";
    text = (
      <>
        <span className="font-semibold text-ink tabular-nums">
          {formatMoney(sumAmounts(open), currency)}
        </span>{" "}
        awaiting payment across {plural(open.length, "invoice")}
        {nextDue ? `, next ${describeDue(nextDue.dueOn, now ?? undefined).toLowerCase()}` : ""}.
      </>
    );
  } else if (hasInvoices) {
    tone = "good";
    text = `You're all caught up. Every ${currency} invoice has been paid.`;
  }
  return (
    <p className="mt-3 flex items-start gap-2.5 text-sm leading-6 text-slate-600">
      <span
        aria-hidden="true"
        className={cn(
          "mt-2.25 h-1.5 w-1.5 shrink-0 rounded-full",
          tone === "neutral" && "bg-slate-300",
          tone === "good" && "bg-emerald-500",
          tone === "warning" && "bg-amber-500",
          tone === "danger" && "bg-rose-500",
        )}
      />
      <span>{text}</span>
    </p>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const now = useNow();
  const {
    user,
    loading,
    invoices,
    invoicesError,
    notifications,
    activeBusiness,
    canCreateInvoices,
    showAllBusinesses,
    hasMultipleBusinesses,
  } = useWorkspace();
  const { currency, currencies, setCurrency } = useReportingCurrency(invoices);
  const [granularity, setGranularity] = useState<Granularity>("month");
  const actions = useInvoiceActions();

  const figures = useMemo(() => {
    const inCurrency = invoices.filter((invoice) => invoice.currency === currency);
    const paid = inCurrency.filter((invoice) => invoice.status === "paid");
    const open = inCurrency.filter((invoice) => invoice.status !== "paid");
    const overdue = inCurrency.filter((invoice) => invoice.status === "overdue");
    const weekly = revenueSeries(invoices, currency, "week", 12);
    const collectedTrend = compareWindows(inCurrency, 30, (invoice) =>
      invoice.status === "paid"
        ? { date: paymentDate(invoice), amount: invoice.amount }
        : null,
    );
    const paidCountTrend = compareWindows(inCurrency, 30, (invoice) =>
      invoice.status === "paid" ? { date: paymentDate(invoice), amount: 1 } : null,
    );
    const oldestOverdue = [...overdue].sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
    const nextDue = [...open]
      .filter((invoice) => invoice.status === "unpaid")
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
    return {
      paid,
      open,
      overdue,
      weekly,
      collectedTrend,
      paidCountTrend,
      oldestOverdue,
      nextDue,
      otherCurrencies: currencies.filter((code) => code !== currency),
    };
  }, [invoices, currency, currencies]);

  const chartData = useMemo(
    () =>
      revenueSeries(
        invoices,
        currency,
        granularity,
        granularity === "week" ? 12 : granularity === "month" ? 12 : 5,
      ),
    [invoices, currency, granularity],
  );

  if (loading || !user) return <PageSkeleton />;

  const firstName = user.name === "Account" ? "" : user.name.split(" ")[0];
  const businessName = showAllBusinesses
    ? "All businesses"
    : activeBusiness?.name || "Your business";
  const recent = invoices.slice(0, 6);
  const outstanding = invoices
    .filter((invoice) => invoice.status !== "paid")
    .sort((first, second) => first.dueOn.localeCompare(second.dueOn))
    .slice(0, 5);
  const clients = topClients(invoices, currency, 5);
  const activity = notifications.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Overview */}
      <section
        aria-label="Overview"
        className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50/50"
      >
        {/* Quiet texture on the right; purely decorative. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/3 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-size-[16px_16px] opacity-60 mask-[linear-gradient(to_left,black,transparent)] sm:block"
        />
        <div className="relative flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:p-8">
          <div className="flex min-w-0 items-start gap-4 sm:gap-5">
            {activeBusiness && !showAllBusinesses && (
              <span className="hidden sm:block">
                <BusinessMark business={activeBusiness} size="lg" />
              </span>
            )}
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5" suppressHydrationWarning>
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {now ? fullDate.format(now) : "\u00a0"}
                </span>
                <span aria-hidden="true" className="text-slate-300">/</span>
                <span className="truncate text-slate-700">{businessName}</span>
              </p>
              <h1 className="mt-2 text-26 font-semibold leading-tight tracking-tight text-ink sm:text-28">
                {now ? greetingForHour(now.getHours()) : "Welcome back"}
                {firstName ? `, ${firstName}` : ""}
              </h1>
              <StatusLine
                hasInvoices={invoices.length > 0 && !invoicesError}
                open={figures.open}
                overdue={figures.overdue}
                nextDue={figures.nextDue}
                currency={currency}
                now={now}
              />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <ScopeToggle />
            <ButtonLink href="/dashboard/invoices/new?assistant=1" icon={Sparkles} className="bg-white">
              Draft with AI
            </ButtonLink>
            <ButtonLink href="/dashboard/invoices/new" variant="primary" icon={Plus}>
              Create invoice
            </ButtonLink>
          </div>
        </div>
      </section>

      {!canCreateInvoices && (
        <div className="flex flex-col gap-4 rounded-xl border border-brand-100 bg-brand-50/50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-brand-100">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">Finish your business profile</p>
              <p className="mt-0.5 text-sm text-slate-600">
                Add your business name and address to start creating invoices.
              </p>
            </div>
          </div>
          <ButtonLink href="/dashboard/settings-page?section=businesses" variant="dark">
            Set up business
          </ButtonLink>
        </div>
      )}

      {invoicesError ? (
        <ErrorNotice>{invoicesError}</ErrorNotice>
      ) : invoices.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title={
              hasMultipleBusinesses && !showAllBusinesses
                ? `No invoices for ${businessName} yet`
                : "Your dashboard fills in as you invoice"
            }
            description="Create your first invoice and Invora will track what's been paid, what's outstanding, and how your revenue grows."
            action={
              <>
                <ButtonLink href="/dashboard/invoices/new?assistant=1" icon={Sparkles}>
                  Draft with AI
                </ButtonLink>
                <ButtonLink href="/dashboard/invoices/new" variant="primary" icon={Plus}>
                  Create invoice
                </ButtonLink>
              </>
            }
          />
          <div className="grid gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-3">
            {[
              ["1", "Set up your business", "Name, address, logos and payment details."],
              ["2", "Add your clients", "Save contacts once, reuse them on every invoice."],
              ["3", "Send and get paid", "Share a link or email it, then mark it paid."],
            ].map(([step, title, text]) => (
              <div key={step} className="bg-white p-5">
                <span className="text-xs font-semibold tabular-nums text-brand-600">
                  Step {step}
                </span>
                <p className="mt-1 text-sm font-medium text-ink">{title}</p>
                <p className="mt-0.5 text-13 text-slate-500">{text}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <>
          {/* KPI cards */}
          <section aria-label="Financial overview" className="space-y-3">
            {(currencies.length > 1 || figures.otherCurrencies.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Figures in {currency}. Amounts in other currencies are never
                  combined.
                </p>
                <CurrencyPicker
                  currency={currency}
                  currencies={currencies}
                  onChange={setCurrency}
                />
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                label="Total revenue"
                icon={Wallet}
                value={formatMoney(sumAmounts(figures.paid), currency)}
                sub={`Collected from ${plural(figures.paid.length, "paid invoice")}`}
                spark={figures.weekly.map((bucket) => bucket.collected)}
                footer={<Trend change={figures.collectedTrend.change} />}
                href="/dashboard/analytics"
              />
              <KpiCard
                label="Outstanding"
                icon={Clock3}
                tone="warning"
                value={formatMoney(sumAmounts(figures.open), currency)}
                sub={`${plural(figures.open.length, "invoice")} awaiting payment`}
                spark={figures.weekly.map((bucket) => bucket.invoiced)}
                sparkColor="var(--color-series-invoiced)"
                footer={
                  <span className="truncate text-xs text-slate-500">
                    {figures.nextDue
                      ? `Next: ${describeDue(figures.nextDue.dueOn, now ?? undefined)}`
                      : "Nothing coming due"}
                  </span>
                }
                href="/dashboard/invoices?status=unpaid"
              />
              <KpiCard
                label="Paid invoices"
                icon={CircleCheck}
                tone="good"
                value={String(figures.paid.length)}
                sub={
                  figures.paid.length + figures.open.length > 0
                    ? `${Math.round((figures.paid.length / (figures.paid.length + figures.open.length)) * 100)}% of ${currency} invoices`
                    : "No invoices yet"
                }
                footer={<Trend change={figures.paidCountTrend.change} />}
                href="/dashboard/invoices?status=paid"
              />
              <KpiCard
                label="Overdue"
                icon={CircleAlert}
                tone="danger"
                value={formatMoney(sumAmounts(figures.overdue), currency)}
                sub={
                  figures.overdue.length
                    ? `${plural(figures.overdue.length, "invoice")} past due`
                    : "Nothing overdue"
                }
                footer={
                  <span className="truncate text-xs text-slate-500">
                    {figures.oldestOverdue
                      ? `Oldest: ${describeDue(figures.oldestOverdue.dueOn, now ?? undefined)}`
                      : "All invoices on schedule"}
                  </span>
                }
                href="/dashboard/invoices?status=overdue"
              />
            </div>
          </section>

          {/* Revenue + outstanding */}
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <Card>
              <CardHeader
                title="Revenue"
                description={`Invoiced by issue date, collected by payment date · ${currency}`}
                action={
                  <Segmented
                    label="Revenue period"
                    size="sm"
                    value={granularity}
                    onChange={setGranularity}
                    options={[
                      { value: "week", label: "Weekly" },
                      { value: "month", label: "Monthly" },
                      { value: "year", label: "Yearly" },
                    ]}
                  />
                }
              />
              <div className="px-5 pb-5 pt-4">
                <RevenueChart data={chartData} currency={currency} />
              </div>
            </Card>

            <Card className="flex flex-col">
              <CardHeader
                title="Outstanding payments"
                description="Soonest due first"
                action={
                  <Link
                    href="/dashboard/invoices?status=unpaid"
                    className="text-13 font-medium text-brand-600 hover:text-brand-700"
                  >
                    View all
                  </Link>
                }
              />
              {outstanding.length === 0 ? (
                <EmptyState
                  icon={CircleCheck}
                  title="All caught up"
                  description="Every invoice has been paid."
                  className="flex-1 py-10"
                />
              ) : (
                <ul className="mt-3 flex-1 divide-y divide-slate-100 px-2 pb-2">
                  {outstanding.map((invoice) => (
                    <li key={invoice.id}>
                      <Link
                        href={`/dashboard/invoices/${invoice.id}`}
                        className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"
                      >
                        <span
                          className={cn(
                            "h-8 w-1 shrink-0 rounded-full",
                            invoice.status === "overdue" ? "bg-rose-500" : "bg-amber-400",
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">
                            {invoice.client}
                          </span>
                          <span
                            className={cn(
                              "block text-xs",
                              invoice.status === "overdue" ? "text-rose-600" : "text-slate-500",
                            )}
                          >
                            {describeDue(invoice.dueOn, now ?? undefined)}
                          </span>
                        </span>
                        <span className="text-sm font-medium tabular-nums text-ink">
                          {formatMoney(invoice.amount, invoice.currency)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Recent invoices */}
          <Card>
            <CardHeader
              title="Recent invoices"
              action={
                <Link
                  href="/dashboard/invoices"
                  className="text-13 font-medium text-brand-600 hover:text-brand-700"
                >
                  View all
                </Link>
              }
            />
            <div className="relative mt-3 overflow-x-auto">
              <table className="w-full min-w-160 text-left text-sm">
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50/60 text-xs text-slate-500">
                    <th className="px-5 py-2.5 font-medium">Invoice</th>
                    <th className="px-3 py-2.5 font-medium">Client</th>
                    <th className="px-3 py-2.5 font-medium">Issued</th>
                    <th className="px-3 py-2.5 font-medium">Due</th>
                    <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="w-12 px-3 py-2.5">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((invoice) => (
                    <tr
                      key={invoice.id}
                      onClick={() => router.push(`/dashboard/invoices/${invoice.id}`)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3">
                        <Link
                          href={`/dashboard/invoices/${invoice.id}`}
                          onClick={(event) => event.stopPropagation()}
                          className="font-medium tabular-nums text-ink hover:text-brand-600"
                        >
                          {invoice.invoiceNumber}
                        </Link>
                      </td>
                      <td className="max-w-48 truncate px-3 py-3 text-slate-700">{invoice.client}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                        {formatDate(invoice.issuedOn)}
                      </td>
                      <td
                        className={cn(
                          "whitespace-nowrap px-3 py-3",
                          invoice.status === "overdue" ? "text-rose-600" : "text-slate-500",
                        )}
                      >
                        {formatDate(invoice.dueOn)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-ink">
                        {formatMoney(invoice.amount, invoice.currency)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={invoice.status} />
                      </td>
                      <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                        <RowMenu
                          label={`Actions for ${invoice.invoiceNumber}`}
                          items={actions.actionsFor(invoice)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Activity, clients, quick actions */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader
                title="Recent activity"
                action={
                  <Link
                    href="/dashboard/notifications-page"
                    className="text-13 font-medium text-brand-600 hover:text-brand-700"
                  >
                    View all
                  </Link>
                }
              />
              {activity.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500">No activity yet.</p>
              ) : (
                <ol className="relative mt-4 space-y-4 px-5 pb-5 before:absolute before:bottom-6 before:left-8.5 before:top-2 before:w-px before:bg-slate-100">
                  {activity.map((notification) => {
                    const { icon: Icon, className } = notificationIcon(notification.type);
                    return (
                      <li key={notification.id} className="relative flex gap-3">
                        <span
                          className={cn(
                            "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-4 ring-white",
                            className,
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="text-13 leading-5 text-slate-700">
                            {notification.message}
                          </p>
                          <p className="text-xs text-slate-400">
                            {timeAgo(notification.createdAt?.toDate(), now ?? undefined)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Top clients"
                description={`By amount invoiced in ${currency}`}
                action={
                  <Link
                    href="/dashboard/clients"
                    className="text-13 font-medium text-brand-600 hover:text-brand-700"
                  >
                    View all
                  </Link>
                }
              />
              <div className="px-5 pb-5 pt-4">
                {clients.length === 0 ? (
                  <p className="py-4 text-sm text-slate-500">No clients yet.</p>
                ) : (
                  <RankedBars
                    format={(value) => formatMoney(value, currency)}
                    rows={clients.map((client) => ({
                      key: client.name,
                      label: client.name,
                      value: client.invoiced,
                      detail:
                        client.outstanding > 0
                          ? `${formatMoney(client.outstanding, currency)} outstanding`
                          : `${plural(client.count, "invoice")}, all paid`,
                    }))}
                  />
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Quick actions" />
              <ul className="grid gap-1 p-2 pt-3">
                {quickActions.map((action) => (
                  <li key={action.label}>
                    <Link
                      href={action.href}
                      className="group flex items-center gap-3 rounded-lg p-3 transition-colors hover:bg-slate-50"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors group-hover:border-brand-200 group-hover:text-brand-600">
                        <action.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{action.label}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {action.description}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-300 transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-brand-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
      {actions.dialogs}
    </div>
  );
}
