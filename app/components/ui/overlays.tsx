"use client";

import { X } from "lucide-react";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react";
import { Button, cn } from "./primitives";

const subscribeNothing = () => () => undefined;

/**
 * Renders overlays at the end of <body>. Animated or scrolling ancestors would
 * otherwise trap position: fixed (the backdrop only covered one card) and clip menus.
 */
function Portal({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  return mounted ? createPortal(children, document.body) : null;
}

const focusableSelector =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex="-1"])';

/** Escape to close, Tab stays inside, focus returns afterwards, page does not scroll. */
function useModalBehaviour(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !ref.current) return;
      const focusable =
        ref.current.querySelectorAll<HTMLElement>(focusableSelector);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    const autofocus =
      ref.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      ref.current?.querySelector<HTMLElement>(focusableSelector);
    autofocus?.focus();
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [ref]);
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  role = "dialog",
  flush = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  role?: "dialog" | "alertdialog";
  /** Content supplies its own footer; skip the bottom spacing. */
  flush?: boolean;
}) {
  if (!open) return null;
  return (
    <DialogPanel
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
      size={size}
      role={role}
      flush={flush}
    >
      {children}
    </DialogPanel>
  );
}

function DialogPanel({
  onClose,
  title,
  description,
  children,
  footer,
  size,
  role,
  flush,
}: {
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size: "sm" | "md" | "lg";
  role: "dialog" | "alertdialog";
  flush: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useModalBehaviour(ref, onClose);

  return (
    <Portal>
    <div
      className="fixed inset-0 z-70 flex animate-fade-in items-end justify-center overflow-y-auto bg-slate-950/40 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "flex max-h-[92dvh] w-full animate-slide-up flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl sm:pb-0",
          size === "sm" && "sm:max-w-md",
          size === "md" && "sm:max-w-lg",
          size === "lg" && "sm:max-w-2xl",
        )}
      >
        <header className="flex items-start justify-between gap-4 px-6 pt-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-ink">
              {title}
            </h2>
            {description && (
              <p
                id={descriptionId}
                className="mt-1 text-sm leading-6 text-slate-500"
              >
                {description}
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-1"
            icon={X}
          />
        </header>
        {children && (
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5">
            {children}
          </div>
        )}
        {footer && (
          <footer className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:flex-row sm:justify-end">
            {footer}
          </footer>
        )}
        {!footer && !flush && <div className="h-6" />}
      </section>
    </div>
    </Portal>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
  tone = "danger",
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  tone?: "danger" | "primary";
}) {
  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={description}
      size="sm"
      role="alertdialog"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={tone}
            onClick={onConfirm}
            loading={busy}
            data-autofocus
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}

/** A panel that slides in from the right (from the bottom on phones). */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  if (!open) return null;
  return (
    <DrawerPanel onClose={onClose} title={title} footer={footer} width={width}>
      {children}
    </DrawerPanel>
  );
}

function DrawerPanel({
  onClose,
  title,
  children,
  footer,
  width,
}: {
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  useModalBehaviour(ref, onClose);

  return (
    <Portal>
    <div
      className="fixed inset-0 z-70 flex animate-fade-in justify-end bg-slate-950/30"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "mt-auto flex max-h-[92dvh] w-full animate-slide-up flex-col rounded-t-2xl border-l border-slate-200 bg-white sm:mt-0 sm:h-full sm:max-h-none sm:animate-slide-in-right sm:rounded-none",
          width,
        )}
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5">
          <h2 id={titleId} className="truncate text-15 font-semibold text-ink">
            {title}
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close"
            icon={X}
          />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
            {footer}
          </footer>
        )}
      </section>
    </div>
    </Portal>
  );
}

/* ---------- Dropdown menu ---------- */

export type MenuItem =
  | {
      label: string;
      icon?: ComponentType<{ className?: string }>;
      onSelect: () => void;
      tone?: "danger";
      disabled?: boolean;
    }
  | { separator: true };

export function Menu({
  trigger,
  items,
  align = "right",
  label,
  header,
}: {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    "aria-expanded": boolean;
    "aria-haspopup": "menu";
    "aria-label": string;
  }) => ReactNode;
  items: MenuItem[];
  align?: "left" | "right";
  label: string;
  header?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setPosition(null);
  }, []);

  // Place the menu against the viewport: below the trigger, or above it when
  // there is no room, and never past either edge of the screen.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const trigger = ref.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!trigger || !menu) return;
      const gap = 6;
      const margin = 8;
      const width = menu.offsetWidth;
      const height = menu.scrollHeight;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const below = viewportHeight - trigger.bottom - gap - margin;
      const above = trigger.top - gap - margin;
      const openUp = height > below && above > below;
      const maxHeight = Math.max(120, openUp ? above : below);
      const shown = Math.min(height, maxHeight);
      let left = align === "right" ? trigger.right - width : trigger.left;
      left = Math.min(Math.max(margin, left), viewportWidth - width - margin);
      const top = openUp
        ? trigger.top - gap - shown
        : trigger.bottom + gap;
      setPosition({ top, left, maxHeight });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const inside = (target: EventTarget | null) =>
      target instanceof Node &&
      (ref.current?.contains(target) || menuRef.current?.contains(target));
    const onPointer = (event: MouseEvent) => {
      if (!inside(event.target)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    // Scrolling the page would leave the menu behind; close it instead.
    const onScroll = (event: Event) => {
      if (!inside(event.target)) close();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, close]);

  return (
    <div ref={ref} className="relative">
      {trigger({
        open,
        toggle: () => (open ? close() : setOpen(true)),
        "aria-expanded": open,
        "aria-haspopup": "menu",
        "aria-label": label,
      })}
      {open && (
        <Portal>
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            style={{
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              maxHeight: position?.maxHeight,
              visibility: position ? "visible" : "hidden",
            }}
            className="fixed z-80 min-w-52 max-w-[calc(100vw-16px)] animate-pop-in overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1"
            onClick={(event) => event.stopPropagation()}
          >
            {header}
            {items.map((item, index) =>
              "separator" in item ? (
                <div
                  key={`separator-${index}`}
                  className="my-1 h-px bg-slate-100"
                />
              ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                    item.onSelect();
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-13 transition-colors focus-visible:outline-none disabled:opacity-40",
                    item.tone === "danger"
                      ? "text-rose-700 hover:bg-rose-50 focus-visible:bg-rose-50"
                      : "text-slate-700 hover:bg-slate-50 hover:text-ink focus-visible:bg-slate-50",
                  )}
                >
                  {item.icon && (
                    <item.icon className="h-4 w-4 shrink-0 opacity-70" />
                  )}
                  {item.label}
                </button>
              ),
            )}
          </div>
        </Portal>
      )}
    </div>
  );
}
