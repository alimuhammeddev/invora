"use client";

import {
  useState,
  useRef,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info";
type ToastMessage = {
  id: number;
  message: string;
  type: ToastType;
};
type ToastContextValue = (message: string, type?: ToastType) => void;

const ToastContext = createContext<ToastContextValue | null>(null);

const toastStyles: Record<ToastType, { icon: typeof Info; iconClass: string }> = {
  success: { icon: CircleCheck, iconClass: "text-emerald-600" },
  error: { icon: CircleAlert, iconClass: "text-rose-600" },
  info: { icon: Info, iconClass: "text-brand-600" },
};

export function useToast() {
  const showToast = useContext(ToastContext);
  if (!showToast) {
    throw new Error("useToast must be used within ToastProvider.");
  }
  return showToast;
}

export default function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);

  const showToast: ToastContextValue = (message, type = "success") => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message, type }].slice(-4));
    window.setTimeout(
      () => setToasts((current) => current.filter((toast) => toast.id !== id)),
      type === "error" ? 6000 : 3500,
    );
  };

  function dismissToast(id: number) {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-4 top-[calc(1rem+env(safe-area-inset-top))] z-100 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:top-6 sm:items-end"
      >
        {/* Newest first, so it appears nearest the top edge */}
        {[...toasts].reverse().map((toast) => {
          const { icon: Icon, iconClass } = toastStyles[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className="pointer-events-auto flex w-full max-w-sm animate-pop-in items-start sm:animate-slide-in-right gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-ink"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
              <p className="min-w-0 flex-1 text-sm font-medium leading-5">
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
