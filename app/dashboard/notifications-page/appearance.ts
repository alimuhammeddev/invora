import {
  Building2,
  CircleAlert,
  CircleCheck,
  FilePen,
  FilePlus2,
  FileX2,
  Send,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import type { NotificationKind } from "../../../lib/notifications";

const appearance: Record<NotificationKind, { icon: LucideIcon; className: string; group: string }> = {
  invoice_created: { icon: FilePlus2, className: "bg-brand-50 text-brand-600", group: "Invoices" },
  invoice_sent: { icon: Send, className: "bg-sky-50 text-sky-700", group: "Invoices" },
  invoice_paid: { icon: CircleCheck, className: "bg-emerald-50 text-emerald-600", group: "Payments" },
  invoice_overdue: { icon: CircleAlert, className: "bg-rose-50 text-rose-600", group: "Payments" },
  invoice_updated: { icon: FilePen, className: "bg-slate-100 text-slate-600", group: "Invoices" },
  invoice_deleted: { icon: FileX2, className: "bg-slate-100 text-slate-600", group: "Invoices" },
  client_added: { icon: UserPlus, className: "bg-violet-50 text-violet-600", group: "Clients" },
  business_added: { icon: Building2, className: "bg-slate-100 text-slate-600", group: "System" },
};

export function notificationIcon(type: NotificationKind) {
  return appearance[type] ?? appearance.invoice_updated;
}
