"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CircleAlert,
  FilePlus2,
  Pencil,
  Search,
  SearchX,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import {
  buildClientDirectory,
  deleteClient,
  type ClientSummary,
} from "../../../lib/clients";
import { formatDate, formatMoneyMap, plural } from "../../../lib/format";
import { useToast } from "../../components/ToastProvider";
import { ConfirmDialog } from "../../components/ui/overlays";
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorNotice,
  PageHeader,
  Segmented,
  cn,
  inputClass,
} from "../../components/ui/primitives";
import { PageSkeleton, RowMenu, ScopeToggle } from "../components/shared";
import { useWorkspace } from "../workspace";
import ClientFormDialog from "./components/ClientFormDialog";

type Filter = "all" | "outstanding" | "saved";

function Clients() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const showToast = useToast();
  const { loading, user, clients, clientsError, invoices } = useWorkspace();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [formOpen, setFormOpen] = useState(searchParams.get("new") === "1");
  const [editing, setEditing] = useState<ClientSummary | null>(null);
  const [deleting, setDeleting] = useState<ClientSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const directory = useMemo(
    () => buildClientDirectory(clients, invoices),
    [clients, invoices],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return directory.filter(
      (client) =>
        (filter === "all" ||
          (filter === "saved" && client.record) ||
          (filter === "outstanding" && Object.values(client.outstanding).some((v) => v > 0))) &&
        (!q ||
          client.name.toLowerCase().includes(q) ||
          client.email.toLowerCase().includes(q) ||
          client.company.toLowerCase().includes(q)),
    );
  }, [directory, query, filter]);

  if (loading || !user) return <PageSkeleton variant="list" />;

  const withOutstanding = directory.filter((client) =>
    Object.values(client.outstanding).some((value) => value > 0),
  ).length;

  function menuFor(client: ClientSummary) {
    return [
      {
        label: "New invoice",
        icon: FilePlus2,
        onSelect: () => router.push(`/dashboard/invoices/new?client=${encodeURIComponent(client.key)}`),
      },
      {
        label: client.record ? "Edit details" : "Save as client",
        icon: client.record ? Pencil : UserPlus,
        onSelect: () => setEditing(client),
      },
      ...(client.record
        ? [
            { separator: true as const },
            {
              label: "Delete client",
              icon: Trash2,
              tone: "danger" as const,
              onSelect: () => setDeleting(client),
            },
          ]
        : []),
    ];
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        description={
          directory.length
            ? `${plural(directory.length, "client")} · ${withOutstanding} with an outstanding balance`
            : "Everyone you bill, with their history and balances."
        }
        actions={
          <>
            <ScopeToggle />
            <Button variant="primary" icon={UserPlus} onClick={() => setFormOpen(true)}>
              Add client
            </Button>
          </>
        }
      />

      {clientsError && (
        <ErrorNotice>
          {clientsError} Clients from your invoices are still shown below.
        </ErrorNotice>
      )}

      {directory.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="No clients yet"
            description="Add a client to reuse their details on every invoice. Anyone you invoice also appears here automatically."
            action={
              <>
                <Button variant="primary" icon={UserPlus} onClick={() => setFormOpen(true)}>
                  Add client
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <Segmented
              label="Filter clients"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", count: directory.length },
                { value: "outstanding", label: "Owes you", count: withOutstanding },
                { value: "saved", label: "Saved", count: directory.filter((c) => c.record).length },
              ]}
            />
            <label className="relative block sm:w-72">
              <span className="sr-only">Search clients</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, company or email"
                className={cn(inputClass, "h-9 pl-9")}
              />
            </label>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={SearchX} title="No matching clients" description="Try another name or filter." />
          ) : (
            <>
              <div className="relative hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50/60 text-xs text-slate-500">
                      <th className="px-5 py-2.5 font-medium">Client</th>
                      <th className="px-3 py-2.5 font-medium">Invoices</th>
                      <th className="px-3 py-2.5 text-right font-medium">Total invoiced</th>
                      <th className="px-3 py-2.5 text-right font-medium">Outstanding</th>
                      <th className="px-3 py-2.5 font-medium">Last invoice</th>
                      <th className="w-12 px-3 py-2.5"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((client) => (
                      <tr
                        key={client.key}
                        onClick={() => router.push(`/dashboard/clients/${encodeURIComponent(client.key)}`)}
                        className="cursor-pointer transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={client.name} />
                            <div className="min-w-0">
                              <Link
                                href={`/dashboard/clients/${encodeURIComponent(client.key)}`}
                                onClick={(event) => event.stopPropagation()}
                                className="block truncate font-medium text-ink hover:text-brand-600"
                              >
                                {client.name}
                              </Link>
                              <p className="truncate text-xs text-slate-500">
                                {client.email || client.company || (client.record ? "Saved client" : "From invoices")}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {client.invoices.length}
                          {client.overdueCount > 0 && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-rose-50 px-1.5 py-0.5 text-11 font-medium text-rose-700">
                              <CircleAlert className="h-3 w-3" />
                              {client.overdueCount} overdue
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-ink">{formatMoneyMap(client.invoiced)}</td>
                        <td
                          className={cn(
                            "px-3 py-3 text-right font-medium tabular-nums",
                            client.overdueCount ? "text-rose-600" : "text-ink",
                          )}
                        >
                          {formatMoneyMap(client.outstanding)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                          {client.lastInvoiceOn ? formatDate(client.lastInvoiceOn) : "—"}
                        </td>
                        <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                          <RowMenu label={`Actions for ${client.name}`} items={menuFor(client)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="divide-y divide-slate-100 md:hidden">
                {filtered.map((client) => (
                  <li key={client.key} className="flex items-center gap-3 px-4 py-3.5">
                    <Link href={`/dashboard/clients/${encodeURIComponent(client.key)}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={client.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{client.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {plural(client.invoices.length, "invoice")} · {formatMoneyMap(client.outstanding, "Nothing owed")}
                        </p>
                      </div>
                    </Link>
                    <RowMenu label={`Actions for ${client.name}`} items={menuFor(client)} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}

      <ClientFormDialog
        open={formOpen || editing !== null}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        clientId={editing?.record?.id}
        initial={
          editing
            ? {
                name: editing.name,
                email: editing.email,
                phone: editing.phone,
                address: editing.address,
                company: editing.company,
                notes: editing.record?.notes ?? "",
              }
            : undefined
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? "client"}?`}
        description="The saved contact details are removed. Invoices already sent to this client are kept."
        confirmLabel="Delete client"
        busy={deleteBusy}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!user || !deleting?.record) return;
          setDeleteBusy(true);
          try {
            await deleteClient(user.uid, deleting.record.id);
            showToast(`${deleting.name} deleted`);
            setDeleting(null);
          } catch (error) {
            showToast(error instanceof Error ? error.message : "Could not delete client.", "error");
          } finally {
            setDeleteBusy(false);
          }
        }}
      />
    </div>
  );
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <Clients />
    </Suspense>
  );
}
