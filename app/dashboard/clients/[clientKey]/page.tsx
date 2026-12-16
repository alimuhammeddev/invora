"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  FilePlus2,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  UserPlus,
  UserX,
} from "lucide-react";
import { useMemo, useState } from "react";
import { paymentPerformance } from "../../../../lib/analytics";
import {
  buildClientDirectory,
  deleteClient,
  nameKey,
} from "../../../../lib/clients";
import {
  describeDue,
  formatDate,
  formatMoney,
  formatMoneyMap,
  plural,
} from "../../../../lib/format";
import { useToast } from "../../../components/ToastProvider";
import { ConfirmDialog } from "../../../components/ui/overlays";
import {
  Avatar,
  Button,
  ButtonLink,
  Card,
  CardHeader,
  EmptyState,
  StatusBadge,
  cn,
} from "../../../components/ui/primitives";
import { PageSkeleton } from "../../components/shared";
import { useWorkspace } from "../../workspace";
import ClientFormDialog from "../components/ClientFormDialog";

export default function ClientProfilePage() {
  const params = useParams<{ clientKey: string }>();
  const router = useRouter();
  const showToast = useToast();
  const { loading, user, clients, allInvoices } = useWorkspace();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Accept the key whether or not the router has already decoded it.
  const raw = params.clientKey;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Not URI-encoded.
  }
  const keys = [raw, decoded];
  const directory = useMemo(
    () => buildClientDirectory(clients, allInvoices),
    [clients, allInvoices],
  );
  // A name-based link still finds a client who has since been saved.
  const client =
    directory.find((entry) => keys.includes(entry.key)) ??
    directory.find((entry) => keys.includes(nameKey(entry.name)));

  if (loading || !user) return <PageSkeleton variant="detail" />;

  if (!client) {
    return (
      <Card>
        <EmptyState
          icon={UserX}
          title="Client not found"
          description="This client may have been deleted."
          action={<ButtonLink href="/dashboard/clients">Back to clients</ButtonLink>}
        />
      </Card>
    );
  }

  const performance = paymentPerformance(client.invoices);
  const firstInvoice = [...client.invoices].sort((a, b) => a.issuedOn.localeCompare(b.issuedOn))[0];
  const paidCount = client.invoices.filter((invoice) => invoice.status === "paid").length;
  const newInvoiceHref = `/dashboard/invoices/new?client=${encodeURIComponent(client.key)}`;

  const stats = [
    { label: "Total invoiced", value: formatMoneyMap(client.invoiced, "Nothing yet") },
    { label: "Paid", value: formatMoneyMap(client.paid, "Nothing yet") },
    {
      label: "Outstanding",
      value: formatMoneyMap(client.outstanding, "Nothing owed"),
      tone: client.overdueCount ? "text-rose-600" : undefined,
    },
    {
      label: "Average time to pay",
      value:
        performance.averageDaysToPay === null
          ? "—"
          : plural(Math.round(performance.averageDaysToPay), "day"),
      note:
        performance.timed > 0
          ? `${performance.onTime} of ${performance.timed} paid on time`
          : "Shown once payments are recorded",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <Link
            href="/dashboard/clients"
            aria-label="Back to clients"
            className="mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Avatar name={client.name} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-ink">{client.name}</h1>
            <p className="mt-0.5 text-13 text-slate-500">
              {client.company ? `${client.company} · ` : ""}
              {firstInvoice
                ? `Client since ${formatDate(firstInvoice.issuedOn, "long")}`
                : client.record
                  ? "Saved client, not invoiced yet"
                  : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {client.record ? (
            <>
              <Button icon={Pencil} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
              <Button
                icon={Trash2}
                className="text-rose-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                onClick={() => setDeleteOpen(true)}
              >
                Delete
              </Button>
            </>
          ) : (
            <Button icon={UserPlus} onClick={() => setEditOpen(true)}>
              Save as client
            </Button>
          )}
          <ButtonLink href={newInvoiceHref} variant="primary" icon={FilePlus2}>
            New invoice
          </ButtonLink>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="p-5">
            <p className="text-13 text-slate-500">{stat.label}</p>
            <p className={cn("mt-2 text-lg font-semibold tabular-nums text-ink", stat.tone)}>
              {stat.value}
            </p>
            {stat.note && <p className="mt-1 text-xs text-slate-500">{stat.note}</p>}
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Invoice history"
            description={`${plural(client.invoices.length, "invoice")} · ${paidCount} paid`}
          />
          {client.invoices.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No invoices yet"
              description={`Create the first invoice for ${client.name}. Their details will be filled in for you.`}
              action={
                <ButtonLink href={newInvoiceHref} variant="primary" icon={FilePlus2}>
                  New invoice
                </ButtonLink>
              }
            />
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
              {client.invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    href={`/dashboard/invoices/${invoice.id}`}
                    className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium tabular-nums text-ink">{invoice.invoiceNumber}</p>
                      <p className="truncate text-xs text-slate-500">
                        {invoice.title ? `${invoice.title} · ` : ""}Issued {formatDate(invoice.issuedOn)}
                        {invoice.status !== "paid" && ` · ${describeDue(invoice.dueOn)}`}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums text-ink">
                      {formatMoney(invoice.amount, invoice.currency)}
                    </p>
                    <StatusBadge status={invoice.status} className="hidden sm:inline-flex" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <aside className="space-y-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Contact</h2>
            <dl className="mt-4 space-y-3 text-13">
              {[
                { icon: Mail, value: client.email, href: client.email ? `mailto:${client.email}` : undefined },
                { icon: Phone, value: client.phone, href: client.phone ? `tel:${client.phone}` : undefined },
                { icon: MapPin, value: client.address },
              ].map(({ icon: Icon, value, href }, index) => (
                <div key={index} className="flex gap-2.5">
                  <dt>
                    <Icon className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                  </dt>
                  <dd className="min-w-0 whitespace-pre-line break-words text-slate-700">
                    {value ? (
                      href ? (
                        <a href={href} className="hover:text-brand-600">
                          {value}
                        </a>
                      ) : (
                        value
                      )
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {!client.record && (
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                These details come from past invoices. Save this client to keep and
                edit them.
              </p>
            )}
          </Card>
          {client.record?.notes && (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-ink">Notes</h2>
              <p className="mt-2 whitespace-pre-line text-13 leading-6 text-slate-600">
                {client.record.notes}
              </p>
            </Card>
          )}
        </aside>
      </div>

      <ClientFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        clientId={client.record?.id}
        initial={{
          name: client.name,
          email: client.email,
          phone: client.phone,
          address: client.address,
          company: client.company,
          notes: client.record?.notes ?? "",
        }}
        onSaved={(id) => {
          if (!client.record) router.replace(`/dashboard/clients/${encodeURIComponent(id)}`);
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        title={`Delete ${client.name}?`}
        description="The saved contact details are removed. Their invoices are kept."
        confirmLabel="Delete client"
        busy={deleteBusy}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          if (!client.record) return;
          setDeleteBusy(true);
          try {
            await deleteClient(user.uid, client.record.id);
            showToast(`${client.name} deleted`);
            router.push("/dashboard/clients");
          } catch (error) {
            showToast(error instanceof Error ? error.message : "Could not delete client.", "error");
            setDeleteBusy(false);
          }
        }}
      />
    </div>
  );
}
