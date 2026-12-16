"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpDown,
  CircleCheck,
  Download,
  ExternalLink,
  FileText,
  Mail,
  Pencil,
  Plus,
  Search,
  SearchX,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { describeDue, formatDate, formatMoney } from "../../../lib/format";
import type { InvoiceRecord, InvoiceStatus } from "../../../lib/invoices";
import InvoiceDocument from "../../components/invoice/InvoiceDocument";
import { Drawer } from "../../components/ui/overlays";
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  ErrorNotice,
  PageHeader,
  Segmented,
  StatusBadge,
  cn,
  inputClass,
  statusLabel,
} from "../../components/ui/primitives";
import { PageSkeleton, RowMenu, ScopeToggle } from "../components/shared";
import { useWorkspace } from "../workspace";
import { useInvoiceActions } from "./components/useInvoiceActions";

type Filter = "all" | InvoiceStatus;
type Sort = "newest" | "oldest" | "due" | "amount-desc" | "amount-asc";

const sortLabels: Record<Sort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  due: "Due date (soonest)",
  "amount-desc": "Amount (high to low)",
  "amount-asc": "Amount (low to high)",
};

function sortInvoices(invoices: InvoiceRecord[], sort: Sort) {
  const list = [...invoices];
  switch (sort) {
    case "oldest":
      return list.reverse();
    case "due":
      return list.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    case "amount-desc":
      return list.sort((a, b) => b.amount - a.amount);
    case "amount-asc":
      return list.sort((a, b) => a.amount - b.amount);
    default:
      return list;
  }
}

function toCsv(invoices: InvoiceRecord[]) {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const header = ["Invoice", "Client", "Client email", "Issued", "Due", "Currency", "Subtotal", "Tax", "Discount", "Total", "Status"];
  const rows = invoices.map((invoice) => [
    invoice.invoiceNumber,
    invoice.client,
    invoice.clientEmail ?? "",
    invoice.issuedOn,
    invoice.dueOn,
    invoice.currency,
    invoice.subtotal,
    invoice.tax,
    invoice.discount ?? 0,
    invoice.amount,
    statusLabel(invoice.status),
  ]);
  return [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");
}

function Invoices() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status");
  const { loading, user, invoices, invoicesError, hasMultipleBusinesses } = useWorkspace();
  const [filter, setFilter] = useState<Filter>(
    initialStatus === "paid" || initialStatus === "unpaid" || initialStatus === "overdue"
      ? initialStatus
      : "all",
  );
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [currencyFilter, setCurrencyFilter] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [previewId, setPreviewId] = useState<string | null>(null);
  const actions = useInvoiceActions({ onDeleted: () => setSelected(new Set()) });

  const currencies = useMemo(
    () => [...new Set(invoices.map((invoice) => invoice.currency))].sort(),
    [invoices],
  );
  const counts = useMemo(
    () => ({
      all: invoices.length,
      unpaid: invoices.filter((invoice) => invoice.status === "unpaid").length,
      overdue: invoices.filter((invoice) => invoice.status === "overdue").length,
      paid: invoices.filter((invoice) => invoice.status === "paid").length,
    }),
    [invoices],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortInvoices(
      invoices.filter(
        (invoice) =>
          (filter === "all" || invoice.status === filter) &&
          (currencyFilter === "all" || invoice.currency === currencyFilter) &&
          (!q ||
            invoice.invoiceNumber.toLowerCase().includes(q) ||
            invoice.client.toLowerCase().includes(q) ||
            (invoice.title ?? "").toLowerCase().includes(q) ||
            (invoice.clientEmail ?? "").toLowerCase().includes(q)),
      ),
      sort,
    );
  }, [invoices, filter, currencyFilter, query, sort]);

  if (loading || !user) return <PageSkeleton variant="list" />;

  const selectedInvoices = filtered.filter((invoice) => selected.has(invoice.id));
  const allSelected = filtered.length > 0 && selectedInvoices.length === filtered.length;
  const preview = invoices.find((invoice) => invoice.id === previewId) ?? null;
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function exportCsv(list: InvoiceRecord[]) {
    const blob = new Blob([toCsv(list)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `invora-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const awaiting = counts.unpaid + counts.overdue;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description={
          invoices.length
            ? `${invoices.length} ${invoices.length === 1 ? "invoice" : "invoices"} · ${awaiting} awaiting payment`
            : "Create, send and track every invoice in one place."
        }
        actions={
          <>
            <ScopeToggle />
            <ButtonLink href="/dashboard/invoices/new?assistant=1" icon={Sparkles}>
              Draft with AI
            </ButtonLink>
            <ButtonLink href="/dashboard/invoices/new" variant="primary" icon={Plus}>
              New invoice
            </ButtonLink>
          </>
        }
      />

      {invoicesError ? (
        <ErrorNotice>{invoicesError}</ErrorNotice>
      ) : invoices.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="No invoices yet"
            description={
              hasMultipleBusinesses
                ? "This business has no invoices yet. Create one, or switch to All businesses."
                : "Your invoices will live here. Create one from scratch or describe it to the AI assistant."
            }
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
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
            <Segmented
              label="Filter by status"
              value={filter}
              onChange={(value) => {
                setFilter(value);
                setSelected(new Set());
              }}
              options={[
                { value: "all", label: "All", count: counts.all },
                { value: "unpaid", label: "Open", count: counts.unpaid },
                { value: "overdue", label: "Overdue", count: counts.overdue },
                { value: "paid", label: "Paid", count: counts.paid },
              ]}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative block sm:w-64">
                <span className="sr-only">Search invoices</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search number, client, title"
                  className={cn(inputClass, "h-9 pl-9")}
                />
              </label>
              <div className="flex gap-2">
                {currencies.length > 1 && (
                  <select
                    aria-label="Filter by currency"
                    value={currencyFilter}
                    onChange={(event) => setCurrencyFilter(event.target.value)}
                    className={cn(inputClass, "h-9 w-auto pr-8 text-13")}
                  >
                    <option value="all">All currencies</option>
                    {currencies.map((code) => (
                      <option key={code}>{code}</option>
                    ))}
                  </select>
                )}
                <label className="relative">
                  <span className="sr-only">Sort invoices</span>
                  <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as Sort)}
                    className={cn(inputClass, "h-9 w-auto pl-8 pr-8 text-13")}
                  >
                    {Object.entries(sortLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  size="icon"
                  icon={Download}
                  aria-label="Export as CSV"
                  title="Export as CSV"
                  onClick={() => exportCsv(filtered)}
                  disabled={!filtered.length}
                />
              </div>
            </div>
          </div>

          {/* Bulk bar */}
          {selectedInvoices.length > 0 && (
            <div className="flex animate-pop-in flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/50 px-4 py-2.5">
              <span className="text-13 font-medium text-ink">
                {selectedInvoices.length} selected
              </span>
              <div className="ml-auto flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon={CircleCheck}
                  loading={actions.busyId === "bulk"}
                  disabled={selectedInvoices.every((invoice) => invoice.status === "paid")}
                  onClick={async () => {
                    await actions.markPaid(selectedInvoices);
                    setSelected(new Set());
                  }}
                >
                  Mark paid
                </Button>
                <Button size="sm" icon={Download} onClick={() => exportCsv(selectedInvoices)}>
                  Export
                </Button>
                <Button
                  size="sm"
                  icon={Trash2}
                  className="text-rose-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                  onClick={() => actions.requestDelete(selectedInvoices)}
                >
                  Delete
                </Button>
                <Button size="icon-sm" variant="ghost" icon={X} aria-label="Clear selection" onClick={() => setSelected(new Set())} />
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No matching invoices"
              description="Try a different search, status or currency."
              action={
                <Button
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                    setCurrencyFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="relative hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50/60 text-xs text-slate-500">
                      <th className="w-10 py-2.5 pl-4">
                        <input
                          type="checkbox"
                          aria-label="Select all invoices"
                          checked={allSelected}
                          onChange={() =>
                            setSelected(allSelected ? new Set() : new Set(filtered.map((invoice) => invoice.id)))
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                        />
                      </th>
                      <th className="px-3 py-2.5 font-medium">Invoice</th>
                      <th className="px-3 py-2.5 font-medium">Client</th>
                      <th className="px-3 py-2.5 font-medium">Issued</th>
                      <th className="px-3 py-2.5 font-medium">Due</th>
                      <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="w-24 px-3 py-2.5">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((invoice) => (
                      <tr
                        key={invoice.id}
                        onClick={() => router.push(`/dashboard/invoices/${invoice.id}`)}
                        className={cn(
                          "group cursor-pointer transition-colors hover:bg-slate-50/70",
                          selected.has(invoice.id) && "bg-brand-50/40",
                        )}
                      >
                        <td className="py-3 pl-4" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${invoice.invoiceNumber}`}
                            checked={selected.has(invoice.id)}
                            onChange={() => toggle(invoice.id)}
                            className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <Link
                            href={`/dashboard/invoices/${invoice.id}`}
                            onClick={(event) => event.stopPropagation()}
                            className="font-medium tabular-nums text-ink hover:text-brand-600"
                          >
                            {invoice.invoiceNumber}
                          </Link>
                          {invoice.title && (
                            <p className="max-w-52 truncate text-xs text-slate-500">{invoice.title}</p>
                          )}
                        </td>
                        <td className="max-w-52 px-3 py-3">
                          <p className="truncate text-slate-700">{invoice.client}</p>
                          {invoice.clientEmail && (
                            <p className="truncate text-xs text-slate-400">{invoice.clientEmail}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-500">{formatDate(invoice.issuedOn)}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <p className={invoice.status === "overdue" ? "text-rose-600" : "text-slate-500"}>
                            {formatDate(invoice.dueOn)}
                          </p>
                          {invoice.status !== "paid" && (
                            <p className={cn("text-xs", invoice.status === "overdue" ? "text-rose-500" : "text-slate-400")}>
                              {describeDue(invoice.dueOn)}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-ink">
                          {formatMoney(invoice.amount, invoice.currency)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={invoice.status} />
                        </td>
                        <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => setPreviewId(invoice.id)}
                              className="hidden h-8 rounded-md px-2 text-xs font-medium text-slate-500 opacity-0 transition-opacity hover:bg-slate-100 hover:text-ink group-hover:opacity-100 focus-visible:opacity-100 lg:block"
                            >
                              Preview
                            </button>
                            <RowMenu
                              label={`Actions for ${invoice.invoiceNumber}`}
                              items={actions.actionsFor(invoice, { onPreview: () => setPreviewId(invoice.id) })}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {filtered.map((invoice) => (
                  <li key={invoice.id} className="flex items-start gap-3 px-4 py-3.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${invoice.invoiceNumber}`}
                      checked={selected.has(invoice.id)}
                      onChange={() => toggle(invoice.id)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 accent-brand-600"
                    />
                    <Link href={`/dashboard/invoices/${invoice.id}`} className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="truncate text-sm font-medium text-ink">{invoice.client}</p>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                          {formatMoney(invoice.amount, invoice.currency)}
                        </p>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-3">
                        <p className="truncate text-xs text-slate-500">
                          {invoice.invoiceNumber} ·{" "}
                          {invoice.status === "paid" ? `Issued ${formatDate(invoice.issuedOn, "dayMonth")}` : describeDue(invoice.dueOn)}
                        </p>
                        <StatusBadge status={invoice.status} />
                      </div>
                    </Link>
                    <RowMenu label={`Actions for ${invoice.invoiceNumber}`} items={actions.actionsFor(invoice)} />
                  </li>
                ))}
              </ul>
              <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                Showing {filtered.length} of {invoices.length}
              </p>
            </>
          )}
        </Card>
      )}

      <Drawer
        open={preview !== null}
        onClose={() => setPreviewId(null)}
        title={preview ? `${preview.invoiceNumber} · ${preview.client}` : ""}
        width="sm:max-w-2xl"
        footer={
          preview && (
            <>
              {preview.status !== "paid" && (
                <ButtonLink href={`/dashboard/invoices/${preview.id}/edit`} icon={Pencil}>
                  Edit
                </ButtonLink>
              )}
              <Button icon={Mail} onClick={() => void actions.send(preview)}>
                Send
              </Button>
              <ButtonLink href={`/dashboard/invoices/${preview.id}`} variant="primary" icon={ExternalLink}>
                Open
              </ButtonLink>
            </>
          )
        }
      >
        {preview && (
          <div className="bg-slate-50 p-4 sm:p-6">
            <InvoiceDocument invoice={preview} />
          </div>
        )}
      </Drawer>
      {actions.dialogs}
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <Invoices />
    </Suspense>
  );
}
