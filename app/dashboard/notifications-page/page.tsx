"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Settings2, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatDate, timeAgo } from "../../../lib/format";
import {
  deleteUserNotifications,
  markUserNotificationsRead,
  type ActivityNotification,
} from "../../../lib/notifications";
import { rulesOutdatedMessage, isPermissionDenied } from "../../../lib/invoices";
import { useToast } from "../../components/ToastProvider";
import { ConfirmDialog } from "../../components/ui/overlays";
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  Segmented,
  cn,
} from "../../components/ui/primitives";
import { PageSkeleton } from "../components/shared";
import { useWorkspace } from "../workspace";
import { notificationIcon } from "./appearance";

type Filter = "all" | "unread" | "Invoices" | "Payments" | "Clients";

function dayGroup(notification: ActivityNotification, now: Date) {
  const date = notification.createdAt?.toDate() ?? now;
  const start = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diff = Math.round((start(now) - start(date)) / 86_400_000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return "This week";
  return formatDate(date, "long").replace(/^\d+ /, "");
}

export default function NotificationsPage() {
  const router = useRouter();
  const showToast = useToast();
  const { user, loading, notifications, unreadCount } = useWorkspace();
  const [filter, setFilter] = useState<Filter>("all");
  const [clearOpen, setClearOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () =>
      notifications.filter((notification) =>
        filter === "all"
          ? true
          : filter === "unread"
            ? !notification.read
            : notificationIcon(notification.type).group === filter,
      ),
    [notifications, filter],
  );

  const groups = useMemo(() => {
    const now = new Date();
    const map = new Map<string, ActivityNotification[]>();
    for (const notification of filtered) {
      const key = dayGroup(notification, now);
      map.set(key, [...(map.get(key) ?? []), notification]);
    }
    return [...map];
  }, [filtered]);

  if (loading || !user) return <PageSkeleton variant="list" />;

  const handleError = (error: unknown) =>
    showToast(
      isPermissionDenied(error) ? rulesOutdatedMessage : "Could not update notifications.",
      "error",
    );

  async function markRead(ids: string[]) {
    if (!user || !ids.length) return;
    try {
      await markUserNotificationsRead(user.uid, ids);
    } catch (error) {
      handleError(error);
    }
  }

  async function remove(ids: string[]) {
    if (!user || !ids.length) return;
    setBusy(true);
    try {
      await deleteUserNotifications(user.uid, ids);
      showToast(ids.length === 1 ? "Notification cleared" : `${ids.length} notifications cleared`);
    } catch (error) {
      handleError(error);
    } finally {
      setBusy(false);
      setClearOpen(false);
    }
  }

  const readIds = notifications.filter((item) => item.read).map((item) => item.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={
          unreadCount
            ? `You have ${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"}.`
            : "You're all caught up."
        }
        actions={
          <>
            <ButtonLink
              href="/dashboard/settings-page?section=notifications"
              variant="ghost"
              icon={Settings2}
            >
              Preferences
            </ButtonLink>
            <Button
              icon={Trash2}
              disabled={!readIds.length}
              onClick={() => setClearOpen(true)}
            >
              Clear read
            </Button>
            <Button
              variant="dark"
              icon={CheckCheck}
              disabled={!unreadCount}
              onClick={async () => {
                await markRead(
                  notifications.filter((item) => !item.read).map((item) => item.id),
                );
                showToast("All notifications marked as read");
              }}
            >
              Mark all as read
            </Button>
          </>
        }
      />

      <Segmented
        label="Filter notifications"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All", count: notifications.length },
          { value: "unread", label: "Unread", count: unreadCount },
          { value: "Invoices", label: "Invoices" },
          { value: "Payments", label: "Payments" },
          { value: "Clients", label: "Clients" },
        ]}
      />

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Bell}
            title={filter === "unread" ? "No unread notifications" : "No activity yet"}
            description={
              filter === "unread"
                ? "New invoice and payment updates will appear here."
                : "You'll see updates here when you create, send or get paid for invoices."
            }
            action={
              filter === "all" ? (
                <ButtonLink href="/dashboard/invoices/new" variant="primary">
                  Create an invoice
                </ButtonLink>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map(([label, items]) => (
            <section key={label} aria-label={label}>
              <h2 className="mb-2 px-1 text-xs font-medium uppercase tracking-wider text-slate-400">
                {label}
              </h2>
              <Card className="divide-y divide-slate-100 overflow-hidden">
                {items.map((notification) => {
                  const { icon: Icon, className } = notificationIcon(notification.type);
                  const href = notification.invoiceId
                    ? `/dashboard/invoices/${notification.invoiceId}`
                    : notification.type === "client_added"
                      ? "/dashboard/clients"
                      : null;
                  return (
                    <div
                      key={notification.id}
                      className={cn(
                        "group relative flex items-start gap-4 px-4 py-4 transition-colors sm:px-5",
                        !notification.read && "bg-brand-50/30",
                        href && "cursor-pointer hover:bg-slate-50",
                      )}
                      onClick={() => {
                        if (!notification.read) void markRead([notification.id]);
                        if (href) router.push(href);
                      }}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                          className,
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {href ? (
                            <Link
                              href={href}
                              onClick={(event) => event.stopPropagation()}
                              className="text-sm font-semibold text-ink hover:text-brand-600"
                            >
                              {notification.title}
                            </Link>
                          ) : (
                            <p className="text-sm font-semibold text-ink">{notification.title}</p>
                          )}
                          {!notification.read && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-1.5 py-px text-10 font-semibold text-white">
                              New
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm leading-5 text-slate-600">
                          {notification.message}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {timeAgo(notification.createdAt?.toDate())}
                        </p>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {!notification.read && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            icon={CheckCheck}
                            aria-label="Mark as read"
                            title="Mark as read"
                            onClick={() => void markRead([notification.id])}
                          />
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          icon={X}
                          aria-label="Clear notification"
                          title="Clear"
                          onClick={() => void remove([notification.id])}
                        />
                      </div>
                    </div>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={clearOpen}
        title="Clear read notifications?"
        description={`${readIds.length} read ${readIds.length === 1 ? "notification" : "notifications"} will be removed. Unread ones stay.`}
        confirmLabel="Clear"
        busy={busy}
        onConfirm={() => void remove(readIds)}
        onClose={() => setClearOpen(false)}
      />
    </div>
  );
}
