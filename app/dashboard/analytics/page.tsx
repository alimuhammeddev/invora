"use client";

import { BarChart3, Info, Plus } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  issueDate,
  paymentDate,
  paymentPerformance,
  percentChange,
  revenueSeries,
  sumAmounts,
  topClients,
  type Granularity,
} from "../../../lib/analytics";
import { formatMoney, plural } from "../../../lib/format";
import type { InvoiceRecord } from "../../../lib/invoices";
import { RankedBars, RevenueChart, SegmentBar } from "../../components/charts";
import {
  ButtonLink,
  Card,
  CardHeader,
  EmptyState,
  ErrorNotice,
  PageHeader,
  Segmented,
  Trend,
} from "../../components/ui/primitives";
import {
  CurrencyPicker,
  PageSkeleton,
  ScopeToggle,
  useReportingCurrency,
} from "../components/shared";
import { useWorkspace } from "../workspace";

type Period = "30d" | "90d" | "12m" | "ytd" | "all";

const periodLabels: Record<Period, string> = {
  "30d": "30 days",
  "90d": "90 days",
  "12m": "12 months",
  ytd: "Year to date",
  all: "All time",
};

function periodRange(period: Period, invoices: InvoiceRecord[], now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  let start: Date;
  if (period === "30d") start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 30);
  else if (period === "90d") start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 90);
  else if (period === "12m") start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  else if (period === "ytd") start = new Date(now.getFullYear(), 0, 1);
  else {
    const earliest = invoices
      .map(issueDate)
      .filter((date): date is Date => date !== null)
      .sort((a, b) => a.getTime() - b.getTime())[0];
    start = earliest ?? new Date(now.getFullYear(), 0, 1);
  }
  const length = end.getTime() - start.getTime();
  const previousStart = new Date(start.getTime() - length);
  return { start, end, previousStart };
}

function chartShape(period: Period, start: Date, now = new Date()): [Granularity, number] {
  if (period === "30d") return ["week", 5];
  if (period === "90d") return ["week", 13];
  if (period === "12m") return ["month", 12];
  if (period === "ytd") return ["month", now.getMonth() + 1];
  const years = now.getFullYear() - start.getFullYear() + 1;
  return years <= 1 ? ["month", now.getMonth() + 1] : years <= 2 ? ["month", 24] : ["year", Math.min(years, 10)];
}

const within = (date: Date | null, start: Date, end: Date) =>
  date !== null && date >= start && date < end;

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: ReactNode;
}) {
  return (
    <Card className="p-5">
      <p className="text-13 font-medium text-slate-500">{label}</p>
      <p className="mt-2 truncate text-2xl font-semibold tracking-[-0.02em] tabular-nums text-ink">{value}</p>
      <div className="mt-2">{detail}</div>
    </Card>
  );
}

export default function AnalyticsPage() {
  const { loading, user, invoices, invoicesError } = useWorkspace();
  const [period, setPeriod] = useState<Period>("12m");
  const { currency, currencies, setCurrency } = useReportingCurrency(invoices);

  const report = useMemo(() => {
    const inCurrency = invoices.filter((invoice) => invoice.currency === currency);
    const { start, end, previousStart } = periodRange(period, inCurrency);
    const issued = inCurrency.filter((invoice) => within(issueDate(invoice), start, end));
    const previousIssued = inCurrency.filter((invoice) =>
      within(issueDate(invoice), previousStart, start),
    );
    const collectedIn = (from: Date, to: Date) =>
      inCurrency.filter((invoice) => within(paymentDate(invoice), from, to));
    const collected = collectedIn(start, end);
    const previousCollected = collectedIn(previousStart, start);
    const paidOfIssued = issued.filter((invoice) => invoice.status === "paid");
    const open = issued.filter((invoice) => invoice.status === "unpaid");
    const overdue = issued.filter((invoice) => invoice.status === "overdue");
    const [granularity, count] = chartShape(period, start);
    const series = revenueSeries(inCurrency, currency, granularity, count);
    const monthly = revenueSeries(inCurrency, currency, "month", 12).reverse();
    const comparable = period !== "all";

    return {
      issued,
      collected,
      open,
      overdue,
      paidOfIssued,
      series,
      monthly,
      collectedTotal: sumAmounts(collected),
      collectedChange: comparable
        ? percentChange(sumAmounts(collected), sumAmounts(previousCollected))
        : null,
      invoicedTotal: sumAmounts(issued),
      invoicedChange: comparable
        ? percentChange(sumAmounts(issued), sumAmounts(previousIssued))
        : null,
      averageValue: issued.length ? sumAmounts(issued) / issued.length : 0,
      previousAverage: previousIssued.length
        ? sumAmounts(previousIssued) / previousIssued.length
        : 0,
      completionRate: issued.length ? (paidOfIssued.length / issued.length) * 100 : null,
      performance: paymentPerformance(collected),
      clients: topClients(issued, currency, 6),
    };
  }, [invoices, currency, period]);

  if (loading || !user) return <PageSkeleton />;

  const money = (value: number) => formatMoney(value, currency);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="How much you invoice, how much comes in, and how quickly."
        actions={<ScopeToggle />}
      />

      {invoicesError ? (
        <ErrorNotice>{invoicesError}</ErrorNotice>
      ) : invoices.length === 0 ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="No data to analyse yet"
            description="Analytics are built from your real invoices. Create and get paid for a few, and trends will appear here."
            action={
              <ButtonLink href="/dashboard/invoices/new" variant="primary" icon={Plus}>
                Create invoice
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Segmented
              label="Reporting period"
              value={period}
              onChange={setPeriod}
              options={(Object.keys(periodLabels) as Period[]).map((value) => ({
                value,
                label: periodLabels[value],
              }))}
            />
            <CurrencyPicker currency={currency} currencies={currencies} onChange={setCurrency} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Revenue collected"
              value={money(report.collectedTotal)}
              detail={
                period === "all" ? (
                  <span className="text-xs text-slate-500">{plural(report.collected.length, "payment")}</span>
                ) : (
                  <Trend change={report.collectedChange} label="vs previous period" />
                )
              }
            />
            <Stat
              label="Invoiced"
              value={money(report.invoicedTotal)}
              detail={
                period === "all" ? (
                  <span className="text-xs text-slate-500">{plural(report.issued.length, "invoice")}</span>
                ) : (
                  <Trend change={report.invoicedChange} label="vs previous period" />
                )
              }
            />
            <Stat
              label="Average invoice value"
              value={report.issued.length ? money(report.averageValue) : "—"}
              detail={
                period === "all" ? (
                  <span className="text-xs text-slate-500">Across {plural(report.issued.length, "invoice")}</span>
                ) : (
                  <Trend
                    change={percentChange(report.averageValue, report.previousAverage)}
                    label="vs previous period"
                  />
                )
              }
            />
            <Stat
              label="Completion rate"
              value={report.completionRate === null ? "—" : `${Math.round(report.completionRate)}%`}
              detail={
                <span className="text-xs text-slate-500">
                  {report.paidOfIssued.length} of {plural(report.issued.length, "invoice")} paid
                </span>
              }
            />
          </div>

          <Card>
            <CardHeader
              title="Revenue trend"
              description={`${periodLabels[period]} · ${currency}`}
            />
            <div className="px-5 pb-5 pt-4">
              <RevenueChart data={report.series} currency={currency} height={280} />
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Paid vs outstanding"
                description={`Invoices issued in the last ${periodLabels[period].toLowerCase()}`}
              />
              <div className="px-5 pb-5 pt-5">
                <SegmentBar
                  format={money}
                  segments={[
                    {
                      label: "Paid",
                      value: sumAmounts(report.paidOfIssued),
                      color: "var(--color-status-paid)",
                      detail: plural(report.paidOfIssued.length, "invoice"),
                    },
                    {
                      label: "Open",
                      value: sumAmounts(report.open),
                      color: "var(--color-status-open)",
                      detail: plural(report.open.length, "invoice"),
                    },
                    {
                      label: "Overdue",
                      value: sumAmounts(report.overdue),
                      color: "var(--color-status-overdue)",
                      detail: plural(report.overdue.length, "invoice"),
                    },
                  ]}
                />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Payment performance"
                description="Payments received in this period"
              />
              <div className="px-5 pb-5 pt-5">
                {report.performance.timed === 0 ? (
                  <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-13 leading-5 text-slate-600">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    Invora records the payment date when you mark an invoice as paid.
                    Timing appears here once invoices are marked paid.
                  </p>
                ) : (
                  <>
                    <SegmentBar
                      format={(value) => plural(value, "invoice")}
                      segments={[
                        {
                          label: "On time",
                          value: report.performance.onTime,
                          color: "var(--color-status-paid)",
                        },
                        {
                          label: "Late",
                          value: report.performance.late,
                          color: "var(--color-status-overdue)",
                        },
                      ]}
                    />
                    <p className="mt-5 border-t border-slate-100 pt-4 text-sm text-slate-600">
                      Clients pay in{" "}
                      <span className="font-semibold text-ink">
                        {plural(Math.round(report.performance.averageDaysToPay ?? 0), "day")}
                      </span>{" "}
                      on average after the invoice is issued.
                    </p>
                  </>
                )}
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card className="overflow-hidden">
              <CardHeader title="Monthly breakdown" description={`Last 12 months · ${currency}`} />
              <div className="relative mt-3 overflow-x-auto">
                <table className="w-full min-w-120 text-left text-sm">
                  <thead>
                    <tr className="border-y border-slate-100 bg-slate-50/60 text-xs text-slate-500">
                      <th className="px-5 py-2.5 font-medium">Month</th>
                      <th className="px-3 py-2.5 text-right font-medium">Issued</th>
                      <th className="px-3 py-2.5 text-right font-medium">Invoiced</th>
                      <th className="px-5 py-2.5 text-right font-medium">Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.monthly.map((month) => (
                      <tr key={month.key} className="hover:bg-slate-50/60">
                        <td className="px-5 py-2.5 text-slate-700">{month.fullLabel}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">{month.invoiceCount}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                          {month.invoiced ? money(month.invoiced) : "—"}
                        </td>
                        <td className="px-5 py-2.5 text-right font-medium tabular-nums text-ink">
                          {month.collected ? money(month.collected) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card>
              <CardHeader title="Top clients" description="By amount invoiced in this period" />
              <div className="px-5 pb-5 pt-4">
                {report.clients.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">No invoices in this period.</p>
                ) : (
                  <RankedBars
                    format={money}
                    rows={report.clients.map((client) => ({
                      key: client.name,
                      label: client.name,
                      value: client.invoiced,
                      detail: `${plural(client.count, "invoice")} · ${money(client.paid)} paid`,
                    }))}
                  />
                )}
              </div>
            </Card>
          </div>

          <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Invoiced amounts use the issue date. Collected amounts use the date an invoice
            was marked paid; invoices paid before Invora recorded payment dates use their
            issue date. Amounts in different currencies are never added together.
          </p>
        </>
      )}
    </div>
  );
}
