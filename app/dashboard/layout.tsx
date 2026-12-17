"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Building2,
  Check,
  ChevronsUpDown,
  FileText,
  LayoutGrid,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import BusinessMark from "../components/BusinessMark";
import { useToast } from "../components/ToastProvider";
import { Menu } from "../components/ui/overlays";
import { Avatar, cn } from "../components/ui/primitives";
import { WorkspaceProvider, useWorkspace } from "./workspace";

/* ---------- Navigation config ---------- */

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  badge?: "notifications";
};

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutGrid, exact: true },
  { label: "Invoices", href: "/dashboard/invoices", icon: FileText },
  { label: "Clients", href: "/dashboard/clients", icon: Users },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  {
    label: "Notifications",
    href: "/dashboard/notifications-page",
    icon: Bell,
    badge: "notifications",
  },
  { label: "Settings", href: "/dashboard/settings-page", icon: Settings },
];

const mobileTabs = navItems.filter((item) =>
  ["Dashboard", "Invoices", "Clients", "Analytics"].includes(item.label),
);

function isActive(pathname: string, item: Pick<NavItem, "href" | "exact">) {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/* ---------- Collapsed sidebar preference ---------- */

const collapsedKey = "invora:sidebar-collapsed";
const collapseListeners = new Set<() => void>();

function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(
    (listener) => {
      collapseListeners.add(listener);
      return () => collapseListeners.delete(listener);
    },
    () => {
      try {
        return window.localStorage.getItem(collapsedKey) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const toggle = useCallback(() => {
    try {
      window.localStorage.setItem(collapsedKey, collapsed ? "0" : "1");
    } catch {
      // Ignore storage failures; the toggle simply won't persist.
    }
    collapseListeners.forEach((listener) => listener());
  }, [collapsed]);
  return [collapsed, toggle] as const;
}

/* ---------- Pieces ---------- */

const BlankIcon = () => <span className="h-4 w-4 shrink-0" />;

function BusinessSwitcher({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { businesses, activeBusiness, setActiveBusinessId } = useWorkspace();
  const showToast = useToast();
  if (!activeBusiness) return null;
  const name = activeBusiness.name || "Set up your business";

  return (
    <Menu
      label="Switch business"
      align="left"
      header={
        <p className="px-2.5 pb-1 pt-1.5 text-11 font-medium uppercase tracking-wider text-slate-400">
          Businesses
        </p>
      }
      items={[
        ...businesses.map((business) => ({
          label: business.name || "Unnamed business",
          icon:
            business.id === activeBusiness.id
              ? Check
              : BlankIcon,
          onSelect: () => {
            setActiveBusinessId(business.id);
            if (business.id !== activeBusiness.id) {
              showToast(`Switched to ${business.name || "business"}`, "info");
            }
          },
        })),
        { separator: true as const },
        {
          label: "Manage businesses",
          icon: Building2,
          onSelect: () => router.push("/dashboard/settings-page?section=businesses"),
        },
      ]}
      trigger={({ toggle, ...aria }) => (
        <button
          type="button"
          onClick={toggle}
          {...aria}
          title={compact ? name : undefined}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-lg text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
            compact ? "justify-center p-1.5" : "border border-slate-200 bg-white p-1.5 pr-2",
          )}
        >
          <BusinessMark business={activeBusiness} />
          {!compact && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-13 font-semibold text-ink">
                  {name}
                </span>
                <span className="block truncate text-11 text-slate-500">
                  {businesses.length > 1
                    ? `${businesses.length} businesses`
                    : "Business"}
                </span>
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
            </>
          )}
        </button>
      )}
    />
  );
}

function NavBadge({ count, dot = false }: { count: number; dot?: boolean }) {
  if (count <= 0) return null;
  if (dot) {
    return (
      <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand-600 ring-2 ring-white" />
    );
  }
  return (
    <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-10 font-semibold tabular-nums text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function AccountMenu({ compact = false, placement = "up" }: { compact?: boolean; placement?: "up" | "down" }) {
  const router = useRouter();
  const showToast = useToast();
  const { user, logout } = useWorkspace();
  if (!user) return null;

  return (
    <div>
      <Menu
        label="Account menu"
        align={placement === "up" ? "left" : "right"}
        header={
          <div className="border-b border-slate-100 px-2.5 pb-2.5 pt-1.5">
            <p className="truncate text-13 font-medium text-ink">{user.name}</p>
            {user.email && (
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            )}
          </div>
        }
        items={[
          {
            label: "Account settings",
            icon: Settings,
            onSelect: () => router.push("/dashboard/settings-page"),
          },
          {
            label: "Notifications",
            icon: Bell,
            onSelect: () => router.push("/dashboard/notifications-page"),
          },
          { separator: true },
          {
            label: "Log out",
            icon: LogOut,
            onSelect: async () => {
              await logout();
              showToast("Logged out");
            },
          },
        ]}
        trigger={({ toggle, ...aria }) => (
          <button
            type="button"
            onClick={toggle}
            {...aria}
            className={cn(
              "flex items-center gap-2.5 rounded-lg text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              compact ? "p-1" : "w-full p-2",
            )}
          >
            <Avatar name={user.name} size={compact ? "sm" : "md"} />
            {!compact && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-13 font-medium text-ink">
                  {user.name}
                </span>
                {user.email && (
                  <span className="block truncate text-11 text-slate-500">
                    {user.email}
                  </span>
                )}
              </span>
            )}
          </button>
        )}
      />
    </div>
  );
}

/* ---------- Desktop sidebar ---------- */

function Sidebar() {
  const pathname = usePathname();
  const { unreadCount } = useWorkspace();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200/80 bg-slate-50/70 transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-18" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center",
          collapsed ? "justify-center px-2" : "justify-between pl-5 pr-3",
        )}
      >
        <Link
          href="/dashboard"
          aria-label="Invora home"
          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          {collapsed ? (
            <Image src="/icon.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
          ) : (
            <Image src="/logo.png" alt="Invora" width={92} height={32} className="h-7 w-auto" priority />
          )}
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className={cn("space-y-3", collapsed ? "px-3" : "px-3")}>
        <BusinessSwitcher compact={collapsed} />
        <Link
          href="/dashboard/invoices/new"
          title={collapsed ? "Create invoice" : undefined}
          className={cn(
            "flex h-9 items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-medium text-white transition-[background-color,transform] hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
            collapsed ? "w-full" : "w-full",
          )}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {!collapsed && "Create invoice"}
          {collapsed && <span className="sr-only">Create invoice</span>}
        </Link>
      </div>

      <nav aria-label="Main" className="mt-5 flex-1 overflow-y-auto px-3">
        <ul className="space-y-0.5">
          {navItems.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            const count = item.badge ? unreadCount : 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "group relative flex h-9 items-center gap-3 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                    collapsed ? "justify-center" : "px-2.5",
                    active
                      ? "bg-white text-ink ring-1 ring-slate-200/80"
                      : "text-slate-600 hover:bg-slate-200/50 hover:text-ink",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4.5 w-4.5 shrink-0 transition-colors",
                      active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600",
                    )}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                  {collapsed && <span className="sr-only">{item.label}</span>}
                  <NavBadge count={count} dot={collapsed} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={cn("shrink-0 border-t border-slate-200/80 p-3", collapsed && "flex flex-col items-center gap-2")}>
        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <AccountMenu compact={collapsed} />
      </div>
    </aside>
  );
}

/* ---------- Mobile ---------- */

function MobileHeader() {
  const { unreadCount } = useWorkspace();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200/80 bg-white px-4 lg:hidden">
      <Link href="/dashboard" aria-label="Invora home" className="mr-1 shrink-0">
        <Image src="/icon.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
      </Link>
      <div className="min-w-0 max-w-56 flex-1">
        <BusinessSwitcher />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Link
          href="/dashboard/notifications-page"
          aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100"
        >
          <Bell className="h-5 w-5" />
          <NavBadge count={unreadCount} dot />
        </Link>
        <AccountMenu compact placement="down" />
      </div>
    </header>
  );
}

/*
 * The bar's top edge dips into a notch around the "+" button, with rounded
 * shoulders, and the page shows through the notch. The notch is drawn as an
 * SVG, 140px wide, centred under the middle tab; the bar to either side is
 * plain white with a top border, so the two join seamlessly.
 *
 * Geometry (SVG units = px): the button is 48px (radius 24) and its centre
 * sits 22px below the bar's top edge, level with the tab icons, at x = 70.
 * Under it the notch follows a circle of radius 29 around that centre (a 5px
 * gap), from 150° round the bottom to 30°, i.e. from (44.9, 36.5) to
 * (95.1, 36.5). Long, gentle curves rise from those points to the top edge at
 * x = 11 and x = 129, flat where they leave the edge and tangent to the circle
 * where they meet it, so there are no visible corners.
 */
const NOTCH_EDGE =
  "M0 0.5 H11 C29 0.5 37.9 24.4 44.9 36.5 A29 29 0 0 0 95.1 36.5 C102.1 24.4 111 0.5 129 0.5 H140";

function BottomNav() {
  const pathname = usePathname();
  const tabs = [mobileTabs[0], mobileTabs[1], null, mobileTabs[2], mobileTabs[3]];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {/* Bar background with the notch */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex">
        <div className="flex-1 border-t border-slate-200 bg-white" />
        <div className="flex w-35 shrink-0 flex-col">
          <svg viewBox="0 0 140 64" className="block h-16 w-35 shrink-0 overflow-visible">
            <path d={`${NOTCH_EDGE} V64 H0 Z`} fill="white" />
            <path
              d={NOTCH_EDGE}
              fill="none"
              className="stroke-slate-200"
              strokeWidth="1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="flex-1 bg-white" />
        </div>
        <div className="flex-1 border-t border-slate-200 bg-white" />
      </div>

      <ul className="relative mx-auto flex max-w-md items-stretch justify-around px-1">
        {tabs.map((item) => {
          if (!item) {
            return (
              <li key="create" className="relative flex-1">
                <Link
                  href="/dashboard/invoices/new"
                  aria-label="Create invoice"
                  className="absolute left-1/2 top-5.5 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand-600 text-white transition-[background-color,transform] hover:bg-brand-700 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200"
                >
                  <Plus className="h-6 w-6" aria-hidden="true" />
                </Link>
              </li>
            );
          }
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-11 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500",
                  active ? "text-brand-600" : "text-slate-500",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-brand-600 transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                  )}
                />
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ---------- Layout ---------- */

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed] = useSidebarCollapsed();
  const { setupError } = useWorkspace();

  return (
    <div
      data-app-shell=""
      className="min-h-screen w-full bg-white text-ink"
      style={{ "--sidebar-width": collapsed ? "72px" : "16rem" } as CSSProperties}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-80 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:ring-2 focus:ring-brand-500"
      >
        Skip to content
      </a>

      <Sidebar />
      <MobileHeader />
      <BottomNav />

      <div
        className={cn(
          "transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-18" : "lg:pl-64",
        )}
      >
        <main
          id="main-content"
          className="w-full px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10"
        >
          {/* Padding sits outside the cap, so the content itself is up to 7xl wide. */}
          <div className="mx-auto w-full max-w-7xl">
          {setupError ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"
            >
              {setupError}
            </p>
          ) : (
            <div key={pathname} className="animate-fade-up">
              {children}
            </div>
          )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <Shell>{children}</Shell>
    </WorkspaceProvider>
  );
}
