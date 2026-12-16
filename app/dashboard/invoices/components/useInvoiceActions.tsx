"use client";

import {
  CircleCheck,
  Copy,
  Download,
  Eye,
  Files,
  Link2,
  Mail,
  Pencil,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { formatCurrencyAmount } from "../../../../lib/currency";
import { formatDate } from "../../../../lib/format";
import {
  createPublicInvoiceShare,
  deleteUserInvoices,
  isPermissionDenied,
  markUserInvoiceSent,
  publicInvoiceUrl,
  markUserInvoicePaid,
  type InvoiceRecord,
} from "../../../../lib/invoices";
import { useToast } from "../../../components/ToastProvider";
import type { MenuItem } from "../../../components/ui/overlays";
import { ConfirmDialog } from "../../../components/ui/overlays";
import { useWorkspace } from "../../workspace";

export function useInvoiceActions(options?: { onDeleted?: () => void }) {
  const router = useRouter();
  const showToast = useToast();
  const { user } = useWorkspace();
  const [pendingDelete, setPendingDelete] = useState<InvoiceRecord[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function ensureShareUrl(invoice: InvoiceRecord) {
    if (!user) throw new Error("Sign in again to share this invoice.");
    const shareId = await createPublicInvoiceShare(user.uid, invoice);
    return publicInvoiceUrl(shareId);
  }

  async function markPaid(invoices: InvoiceRecord[]) {
    if (!user) return;
    const open = invoices.filter((invoice) => invoice.status !== "paid");
    if (!open.length) return;
    setBusyId(open.length === 1 ? open[0].id : "bulk");
    try {
      for (const invoice of open) {
        await markUserInvoicePaid(user.uid, invoice.id);
      }
      showToast(
        open.length === 1
          ? `${open[0].invoiceNumber} marked as paid`
          : `${open.length} invoices marked as paid`,
      );
    } catch {
      showToast("Could not update the invoice status. Try again.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function copyLink(invoice: InvoiceRecord) {
    setBusyId(invoice.id);
    try {
      const url = await ensureShareUrl(invoice);
      await navigator.clipboard.writeText(url);
      showToast("Invoice link copied");
    } catch (error) {
      showToast(
        isPermissionDenied(error)
          ? "Firestore blocked link sharing. Publish the latest firestore.rules."
          : "Could not create or copy the link.",
        "error",
      );
    } finally {
      setBusyId(null);
    }
  }

  /** Opens the user's email app with the invoice link; nothing is sent automatically. */
  async function send(invoice: InvoiceRecord) {
    if (!user) return;
    setBusyId(invoice.id);
    try {
      const url = await ensureShareUrl(invoice);
      const amount = formatCurrencyAmount(invoice.amount, invoice.currency);
      const subject = `Invoice ${invoice.invoiceNumber} from ${invoice.fromName}`;
      const body = [
        `Hello ${invoice.client},`,
        "",
        `Please find invoice ${invoice.invoiceNumber} for ${amount}, due on ${formatDate(invoice.dueOn, "long")}.`,
        "",
        `View and download it here: ${url}`,
        "",
        "Thank you,",
        invoice.fromName,
      ].join("\n");
      window.location.href = `mailto:${encodeURIComponent(invoice.clientEmail ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      await markUserInvoiceSent(user.uid, invoice.id).catch(() => undefined);
      showToast("Email draft opened in your mail app", "info");
    } catch {
      showToast("Could not prepare the invoice email.", "error");
    } finally {
      setBusyId(null);
    }
  }

  function actionsFor(
    invoice: InvoiceRecord,
    extra?: { onPreview?: () => void },
  ): MenuItem[] {
    return [
      ...(extra?.onPreview
        ? [{ label: "Quick preview", icon: Eye, onSelect: extra.onPreview }]
        : []),
      {
        label: "Open invoice",
        icon: Files,
        onSelect: () => router.push(`/dashboard/invoices/${invoice.id}`),
      },
      ...(invoice.status !== "paid"
        ? [
            {
              label: "Edit",
              icon: Pencil,
              onSelect: () => router.push(`/dashboard/invoices/${invoice.id}/edit`),
            },
          ]
        : []),
      {
        label: "Duplicate",
        icon: Copy,
        onSelect: () => router.push(`/dashboard/invoices/new?from=${invoice.id}`),
      },
      { separator: true },
      {
        label: "Send by email",
        icon: Mail,
        onSelect: () => void send(invoice),
      },
      {
        label: "Copy share link",
        icon: Link2,
        onSelect: () => void copyLink(invoice),
      },
      {
        label: "Download PDF",
        icon: Download,
        onSelect: () => router.push(`/dashboard/invoices/${invoice.id}?print=1`),
      },
      ...(invoice.status !== "paid"
        ? [
            {
              label: "Mark as paid",
              icon: CircleCheck,
              onSelect: () => void markPaid([invoice]),
            },
          ]
        : []),
      { separator: true },
      {
        label: "Delete",
        icon: Trash2,
        tone: "danger" as const,
        onSelect: () => setPendingDelete([invoice]),
      },
    ];
  }

  async function confirmDelete() {
    if (!user || !pendingDelete) return;
    setDeleting(true);
    try {
      await deleteUserInvoices(user.uid, pendingDelete);
      showToast(
        pendingDelete.length === 1
          ? `${pendingDelete[0].invoiceNumber} deleted`
          : `${pendingDelete.length} invoices deleted`,
      );
      setPendingDelete(null);
      options?.onDeleted?.();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not delete. Try again.",
        "error",
      );
    } finally {
      setDeleting(false);
    }
  }

  const dialogs: ReactNode = (
    <ConfirmDialog
      open={pendingDelete !== null}
      title={
        pendingDelete && pendingDelete.length > 1
          ? `Delete ${pendingDelete.length} invoices?`
          : "Delete this invoice?"
      }
      description={
        pendingDelete && pendingDelete.length === 1
          ? `${pendingDelete[0].invoiceNumber} for ${pendingDelete[0].client} will be permanently removed, and its share link will stop working. This cannot be undone.`
          : "These invoices will be permanently removed, and their share links will stop working. This cannot be undone."
      }
      confirmLabel={deleting ? "Deleting…" : "Delete"}
      busy={deleting}
      onConfirm={() => void confirmDelete()}
      onClose={() => setPendingDelete(null)}
    />
  );

  return {
    actionsFor,
    markPaid,
    copyLink,
    send,
    requestDelete: (invoices: InvoiceRecord[]) => setPendingDelete(invoices),
    busyId,
    dialogs,
  };
}
