"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import {
  Bell,
  Building2,
  Check,
  CreditCard,
  FileText,
  ImagePlus,
  LogOut,
  Palette,
  Plus,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  PRIMARY_BUSINESS_ID,
  deleteBusiness,
  saveBusiness,
  type Business,
} from "../../../lib/businesses";
import { currencyOptions } from "../../../lib/currency";
import { getFirebaseAuthErrorMessage } from "../../../lib/firebase";
import { plural } from "../../../lib/format";
import { compressLogo } from "../../../lib/logos";
import { notificationData, recordNotification } from "../../../lib/notifications";
import {
  defaultAccentColor,
  emptyBusinessDetails,
  hasRequiredBusinessDetails,
  saveDisplayName,
  savePreferences,
  softDeleteUserAccount,
  type BusinessDetails,
  type NotificationPreferences,
} from "../../../lib/userAccount";
import BusinessMark from "../../components/BusinessMark";
import InvoiceDocument from "../../components/invoice/InvoiceDocument";
import { useToast } from "../../components/ToastProvider";
import { ConfirmDialog, Dialog } from "../../components/ui/overlays";
import {
  Avatar,
  Button,
  Card,
  ErrorNotice,
  Field,
  PageHeader,
  Segmented,
  cn,
  inputClass,
  textareaClass,
} from "../../components/ui/primitives";
import { PageSkeleton } from "../components/shared";
import { useWorkspace } from "../workspace";

type SectionId =
  | "profile"
  | "businesses"
  | "business"
  | "branding"
  | "invoice"
  | "payment"
  | "notifications"
  | "account";

const sections: Array<{ id: SectionId; label: string; icon: LucideIcon; group: string }> = [
  { id: "profile", label: "Personal profile", icon: User, group: "You" },
  { id: "businesses", label: "Businesses", icon: Building2, group: "Business" },
  { id: "business", label: "Business information", icon: Store, group: "Business" },
  { id: "branding", label: "Branding", icon: Palette, group: "Business" },
  { id: "invoice", label: "Invoice defaults", icon: FileText, group: "Business" },
  { id: "payment", label: "Payment details", icon: CreditCard, group: "Business" },
  { id: "notifications", label: "Notifications", icon: Bell, group: "Preferences" },
  { id: "account", label: "Account & security", icon: ShieldCheck, group: "Preferences" },
];

const accentSwatches = ["#3d4deb", "#0b1533", "#0e7490", "#047857", "#b45309", "#be123c", "#7c3aed", "#475569"];

function Panel({
  title,
  description,
  children,
  footer,
  aside,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <Card className="animate-fade-up">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-13 text-slate-500">{description}</p>
        </div>
        {aside}
      </header>
      <div className="p-6">{children}</div>
      {footer && (
        <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/50 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          {footer}
        </footer>
      )}
    </Card>
  );
}

/* ---------- Business fields, edited per section ---------- */

type BusinessGroup = "business" | "branding" | "invoice" | "payment";

const groupCopy: Record<BusinessGroup, { title: string; description: string }> = {
  business: {
    title: "Business information",
    description: "Who you are on every invoice: name, contact details and address.",
  },
  branding: {
    title: "Branding",
    description: "Up to three logos and an accent colour, so invoices match your brand.",
  },
  invoice: {
    title: "Invoice defaults",
    description: "Filled in automatically on new invoices. You can change them per invoice.",
  },
  payment: {
    title: "Payment details",
    description: "Where clients should pay. Shown on invoices from this business.",
  },
};

function BusinessPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { businesses } = useWorkspace();
  if (businesses.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-13 text-slate-500">
      Editing
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClass, "h-8 w-auto py-0 pr-8 text-13 font-medium")}
      >
        {businesses.map((business) => (
          <option key={business.id} value={business.id}>
            {business.name || "Unnamed business"}
          </option>
        ))}
      </select>
    </label>
  );
}

function BusinessFields({
  business,
  group,
  onBusinessChange,
}: {
  business: Business;
  group: BusinessGroup;
  onBusinessChange: (id: string) => void;
}) {
  const { authUser, businesses } = useWorkspace();
  const showToast = useToast();
  const [draft, setDraft] = useState<BusinessDetails>(business);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof BusinessDetails>(key: K, value: BusinessDetails[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(
    Object.fromEntries(Object.keys(draft).map((key) => [key, business[key as keyof BusinessDetails]])),
  );

  async function save() {
    if (!authUser) return;
    setError(null);
    if (group === "business" && !hasRequiredBusinessDetails(draft)) {
      setError("Business name and address are required for invoices.");
      return;
    }
    setSaving(true);
    try {
      await saveBusiness(authUser, { ...draft, id: business.id });
      showToast(`${groupCopy[group].title} saved`);
    } catch {
      setError("Could not save. Check your connection and that the latest firestore.rules are published.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title={groupCopy[group].title}
      description={groupCopy[group].description}
      aside={
        businesses.length > 1 ? (
          <BusinessPicker value={business.id} onChange={onBusinessChange} />
        ) : undefined
      }
      footer={
        <>
          {dirty && <p className="mr-auto hidden text-xs text-slate-500 sm:block">Unsaved changes</p>}
          <Button onClick={() => setDraft(business)} disabled={!dirty || saving}>
            Discard
          </Button>
          <Button variant="primary" loading={saving} disabled={!dirty} onClick={() => void save()}>
            Save changes
          </Button>
        </>
      }
    >
      {error && (
        <div className="mb-5">
          <ErrorNotice>{error}</ErrorNotice>
        </div>
      )}

      {group === "business" && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Business name" className="sm:col-span-2" hint="Appears at the top of your invoices.">
            <input value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Business email" optional>
            <input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Phone number" optional>
            <input type="tel" value={draft.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+234 800 000 0000" className={inputClass} />
          </Field>
          <Field label="Business address" className="sm:col-span-2">
            <textarea rows={3} value={draft.address} onChange={(e) => set("address", e.target.value)} className={textareaClass} />
          </Field>
        </div>
      )}

      {group === "branding" && (
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-13 font-medium text-slate-700">Logos</p>
                <span className="text-xs tabular-nums text-slate-400">{draft.logoDataUrls.length}/3</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {draft.logoDataUrls.map((logo, index) => (
                  <div key={`${logo.slice(-24)}-${index}`} className="group relative flex h-20 w-28 items-center justify-center rounded-lg border border-slate-200 bg-white p-3">
                    <Image src={logo} alt={`Logo ${index + 1}`} width={96} height={56} unoptimized className="max-h-14 w-auto object-contain" />
                    {index === 0 && (
                      <span className="absolute bottom-1 left-1 rounded bg-slate-900/80 px-1 text-9 font-medium text-white">Default</span>
                    )}
                    <div className="absolute right-1 top-1 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                      {index > 0 && (
                        <button
                          type="button"
                          title="Make default"
                          aria-label={`Make logo ${index + 1} the default`}
                          onClick={() =>
                            set("logoDataUrls", [logo, ...draft.logoDataUrls.filter((_, i) => i !== index)])
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-slate-500 ring-1 ring-slate-200 hover:text-brand-600"
                        >
                          <Star className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove logo ${index + 1}`}
                        onClick={() => set("logoDataUrls", draft.logoDataUrls.filter((_, i) => i !== index))}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-slate-500 ring-1 ring-slate-200 hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
                {draft.logoDataUrls.length < 3 && (
                  <label className="flex h-20 w-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-500 transition-colors hover:border-brand-400 hover:text-brand-600">
                    <ImagePlus className="h-4 w-4" />
                    {uploading ? "Preparing…" : "Add logo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={uploading}
                      onChange={async (event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (!file) return;
                        if (!file.type.startsWith("image/")) {
                          setError("Choose an image file for the logo.");
                          return;
                        }
                        setUploading(true);
                        setError(null);
                        try {
                          const url = await compressLogo(file);
                          setDraft((current) =>
                            current.logoDataUrls.length >= 3
                              ? current
                              : { ...current, logoDataUrls: [...current.logoDataUrls, url] },
                          );
                        } catch (logoError) {
                          setError(logoError instanceof Error ? logoError.message : "Could not use this logo.");
                        } finally {
                          setUploading(false);
                        }
                      }}
                    />
                  </label>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                For example a full logo, an icon, and a one-colour version. The first is used by default.
              </p>
            </div>

            <div>
              <p className="mb-2 text-13 font-medium text-slate-700">Accent colour</p>
              <div className="flex flex-wrap items-center gap-2">
                {accentSwatches.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Use ${swatch}`}
                    aria-pressed={draft.accentColor === swatch}
                    onClick={() => set("accentColor", swatch)}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 transition-transform hover:scale-110",
                      draft.accentColor === swatch && "ring-2 ring-slate-400",
                    )}
                    style={{ backgroundColor: swatch }}
                  >
                    {draft.accentColor === swatch && <Check className="h-4 w-4 text-white" />}
                  </button>
                ))}
                <label className="flex h-8 items-center gap-2 rounded-full border border-slate-200 pl-1 pr-3 text-xs text-slate-600">
                  <input
                    type="color"
                    value={draft.accentColor}
                    onChange={(e) => set("accentColor", e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                  />
                  <span className="font-mono uppercase">{draft.accentColor}</span>
                </label>
                {draft.accentColor !== defaultAccentColor && (
                  <button type="button" onClick={() => set("accentColor", defaultAccentColor)} className="text-xs font-medium text-slate-500 hover:text-ink">
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div>
              <p className="mb-2 text-13 font-medium text-slate-700">Default layout</p>
              <Segmented
                label="Default invoice layout"
                value={draft.defaultTemplate}
                onChange={(value) => set("defaultTemplate", value)}
                options={[
                  { value: "classic", label: "Classic" },
                  { value: "modern", label: "Modern" },
                ]}
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-13 font-medium text-slate-700">Preview</p>
            <div className="pointer-events-none max-h-105 overflow-hidden rounded-xl bg-slate-100 p-4 mask-[linear-gradient(to_bottom,black_75%,transparent)]">
              <InvoiceDocument
                invoice={{
                  invoiceNumber: "INV-0001",
                  fromName: draft.name || "Your business",
                  fromAddress: draft.address,
                  fromEmail: draft.email,
                  logoDataUrl: draft.logoDataUrls[0],
                  client: "Sample client",
                  clientAddress: "12 Example Street",
                  issuedOn: "2026-01-05",
                  dueOn: "2026-01-19",
                  items: [{ description: "Design services", quantity: 1, price: 1500 }],
                  subtotal: 1500,
                  tax: 0,
                  amount: 1500,
                  currency: draft.defaultCurrency,
                  bank: "",
                  account: "",
                  accentColor: draft.accentColor,
                  template: draft.defaultTemplate,
                }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">Sample figures, for illustration only.</p>
          </div>
        </div>
      )}

      {group === "invoice" && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Default currency">
            <select value={draft.defaultCurrency} onChange={(e) => set("defaultCurrency", e.target.value)} className={inputClass}>
              {currencyOptions.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.code} · {option.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Default payment terms" optional>
            <input value={draft.defaultPaymentTerms} onChange={(e) => set("defaultPaymentTerms", e.target.value)} placeholder="e.g. Due within 14 days" className={inputClass} />
          </Field>
          <Field label="Default notes and payment instructions" optional className="sm:col-span-2" hint="Shown in the notes section of new invoices.">
            <textarea rows={4} value={draft.paymentInstructions} onChange={(e) => set("paymentInstructions", e.target.value)} placeholder="e.g. Please include the invoice number as your payment reference." className={textareaClass} />
          </Field>
        </div>
      )}

      {group === "payment" && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Bank name" optional>
            <input value={draft.bank} onChange={(e) => set("bank", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Account name" optional>
            <input value={draft.accountName} onChange={(e) => set("accountName", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Account number" optional className="sm:col-span-2">
            <input value={draft.accountNumber} onChange={(e) => set("accountNumber", e.target.value)} className={cn(inputClass, "tabular-nums")} />
          </Field>
          <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
            Invora never processes payments. These details are printed on your invoices so
            clients know where to pay.
          </p>
        </div>
      )}
    </Panel>
  );
}

/* ---------- Businesses list ---------- */

function BusinessesSection({ onEdit }: { onEdit: (id: string, section: SectionId) => void }) {
  const { authUser, businesses, activeBusiness, setActiveBusinessId, allInvoices, businessesError } =
    useWorkspace();
  const showToast = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [removing, setRemoving] = useState<Business | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!authUser) return;
    if (!name.trim() || !address.trim()) {
      setError("Enter the business name and address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const primaryMissing = !hasRequiredBusinessDetails(businesses[0]);
      const id = await saveBusiness(authUser, {
        ...emptyBusinessDetails,
        name,
        address,
        id: primaryMissing ? PRIMARY_BUSINESS_ID : undefined,
      });
      await recordNotification(
        authUser.uid,
        notificationData("business_added", "Business added", `${name.trim()} was added to your account.`),
      ).catch(() => undefined);
      showToast(`${name.trim()} added`);
      setAddOpen(false);
      setName("");
      setAddress("");
      onEdit(id, "business");
    } catch {
      setError("Could not add the business. Publish the latest firestore.rules and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Businesses"
      description="Run several businesses from one account, each with its own details and branding."
      aside={
        <Button variant="primary" icon={Plus} onClick={() => setAddOpen(true)}>
          Add business
        </Button>
      }
    >
      {businessesError && (
        <div className="mb-4">
          <ErrorNotice>{businessesError}</ErrorNotice>
        </div>
      )}
      <ul className="space-y-3">
        {businesses.map((business) => {
          const count = allInvoices.filter(
            (invoice) => (invoice.businessId ?? PRIMARY_BUSINESS_ID) === business.id,
          ).length;
          const active = activeBusiness?.id === business.id;
          const complete = hasRequiredBusinessDetails(business);
          return (
            <li
              key={business.id}
              className={cn(
                "flex flex-col gap-4 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center",
                active ? "border-brand-200 bg-brand-50/30" : "border-slate-200",
              )}
            >
              <BusinessMark business={business} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">
                    {business.name || "Unnamed business"}
                  </p>
                  {business.primary && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-11 font-medium text-slate-600">Primary</span>
                  )}
                  {active && (
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 text-11 font-medium text-brand-700">Active</span>
                  )}
                  {!complete && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-11 font-medium text-amber-700">Needs address</span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {plural(count, "invoice")} · {plural(business.logoDataUrls.length, "logo")}
                  {business.address ? ` · ${business.address.split("\n")[0]}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!active && (
                  <Button size="sm" onClick={() => setActiveBusinessId(business.id)}>
                    Switch to
                  </Button>
                )}
                <Button size="sm" onClick={() => onEdit(business.id, "business")}>
                  Edit
                </Button>
                {!business.primary && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    icon={Trash2}
                    aria-label={`Remove ${business.name}`}
                    className="hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => setRemoving(business)}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs leading-5 text-slate-500">
        The primary business must have a name and address before any invoice can be
        created. Invoices keep the business details they were created with.
      </p>

      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add a business"
        description="You can add logos, colours and payment details next."
        flush
      >
        <form onSubmit={add} className="space-y-4">
          {error && <ErrorNotice>{error}</ErrorNotice>}
          <Field label="Business name">
            <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Business address">
            <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className={textareaClass} />
          </Field>
          <div className="-mx-6 flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:flex-row sm:justify-end">
            <Button onClick={() => setAddOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              Add business
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name || "this business"}?`}
        description="Its profile, logos and payment details are removed. Invoices already created keep their details."
        confirmLabel="Remove business"
        busy={busy}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!authUser || !removing) return;
          setBusy(true);
          try {
            await deleteBusiness(authUser.uid, removing.id);
            if (activeBusiness?.id === removing.id) setActiveBusinessId(PRIMARY_BUSINESS_ID);
            showToast(`${removing.name || "Business"} removed`);
            setRemoving(null);
          } catch {
            showToast("Could not remove the business.", "error");
          } finally {
            setBusy(false);
          }
        }}
      />
    </Panel>
  );
}

/* ---------- Profile ---------- */

function ProfileSection() {
  const { authUser, user, refreshUser } = useWorkspace();
  const showToast = useToast();
  const [name, setName] = useState(user?.name === "Account" ? "" : (user?.name ?? ""));
  const [saving, setSaving] = useState(false);
  const dirty = name.trim() !== (authUser?.displayName ?? "").trim();

  async function save() {
    if (!authUser) return;
    setSaving(true);
    try {
      await updateProfile(authUser, { displayName: name.trim() });
      await saveDisplayName(authUser, name);
      refreshUser();
      showToast("Profile updated");
    } catch {
      showToast("Could not update your profile.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="Personal profile"
      description="How you appear in Invora."
      footer={
        <Button variant="primary" loading={saving} disabled={!dirty || !name.trim()} onClick={() => void save()}>
          Save changes
        </Button>
      }
    >
      <div className="flex items-center gap-4">
        <Avatar name={name || user?.email || "?"} size="lg" />
        <div>
          <p className="text-sm font-medium text-ink">{name || "Your name"}</p>
          <p className="text-xs text-slate-500">{user?.email}</p>
        </div>
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Field label="Full name">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Email address" hint="Your sign-in email can't be changed here.">
          <input value={user?.email ?? ""} readOnly disabled className={inputClass} />
        </Field>
      </div>
    </Panel>
  );
}

/* ---------- Notifications ---------- */

const notificationRows: Array<{ key: keyof NotificationPreferences; title: string; description: string }> = [
  { key: "invoice_paid", title: "Payments received", description: "When an invoice is marked as paid." },
  { key: "invoice_overdue", title: "Overdue invoices", description: "When an invoice passes its due date unpaid." },
  { key: "invoice_sent", title: "Invoices sent", description: "When you email an invoice to a client." },
  { key: "invoice_created", title: "Invoices created", description: "When a new invoice is saved." },
  { key: "invoice_updated", title: "Edits and deletions", description: "When an invoice is edited or deleted." },
  { key: "client_activity", title: "Clients and businesses", description: "When clients or businesses are added." },
];

function NotificationsSection() {
  const { authUser, preferences } = useWorkspace();
  const showToast = useToast();
  const [draft, setDraft] = useState(preferences.notifications);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(preferences.notifications);

  return (
    <Panel
      title="Notifications"
      description="Choose which updates appear in your activity feed and unread count."
      footer={
        <Button
          variant="primary"
          loading={saving}
          disabled={!dirty}
          onClick={async () => {
            if (!authUser) return;
            setSaving(true);
            try {
              await savePreferences(authUser, { notifications: draft });
              showToast("Notification preferences saved");
            } catch {
              showToast("Could not save preferences.", "error");
            } finally {
              setSaving(false);
            }
          }}
        >
          Save preferences
        </Button>
      }
    >
      <ul className="-my-2 divide-y divide-slate-100">
        {notificationRows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-6 py-4">
            <div>
              <p className="text-sm font-medium text-ink">{row.title}</p>
              <p className="mt-0.5 text-13 text-slate-500">{row.description}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft[row.key]}
              aria-label={row.title}
              onClick={() => setDraft((current) => ({ ...current, [row.key]: !current[row.key] }))}
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
                draft[row.key] ? "bg-brand-600" : "bg-slate-200",
              )}
            >
              <span
                className={cn(
                  "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-200",
                  draft[row.key] && "translate-x-5",
                )}
              />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-slate-500">
        Invora shows these in the app. It doesn&apos;t send email notifications.
      </p>
    </Panel>
  );
}

/* ---------- Account ---------- */

function AccountSection() {
  const router = useRouter();
  const showToast = useToast();
  const { authUser, user, allInvoices, clients, businesses, logout } = useWorkspace();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (!authUser?.email) return;
    setError(null);
    if (next.length < 8) return setError("Use at least 8 characters for the new password.");
    if (next !== confirm) return setError("The new passwords don't match.");
    setSaving(true);
    try {
      await reauthenticateWithCredential(authUser, EmailAuthProvider.credential(authUser.email, current));
      await updatePassword(authUser, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      showToast("Password updated");
    } catch (passwordError) {
      setError(getFirebaseAuthErrorMessage(passwordError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Panel title="Usage" description="What's in your account.">
        <dl className="grid gap-4 sm:grid-cols-3">
          {[
            ["Invoices", allInvoices.length],
            ["Saved clients", clients.length],
            ["Businesses", businesses.length],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-slate-200 p-4">
              <dt className="text-13 text-slate-500">{label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      {user?.usesPassword ? (
        <Panel title="Password" description="Change the password you use to sign in.">
          <form onSubmit={changePassword} className="grid max-w-lg gap-4">
            {error && <ErrorNotice>{error}</ErrorNotice>}
            <Field label="Current password">
              <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
            </Field>
            <Field label="New password" hint="At least 8 characters.">
              <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Confirm new password">
              <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
            </Field>
            <div>
              <Button type="submit" variant="primary" loading={saving} disabled={!current || !next || !confirm}>
                Update password
              </Button>
            </div>
          </form>
        </Panel>
      ) : (
        <Panel title="Sign-in method" description="You sign in with Google. Manage your password in your Google account.">
          <p className="text-sm text-slate-600">{user?.email}</p>
        </Panel>
      )}

      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Sign out</h2>
          <p className="mt-0.5 text-13 text-slate-500">Sign out of Invora on this device.</p>
        </div>
        <Button icon={LogOut} onClick={() => void logout()}>
          Log out
        </Button>
      </Card>

      <Card className="flex flex-col gap-4 border-rose-200 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-rose-700">Delete account</h2>
          <p className="mt-0.5 text-13 text-slate-500">
            Your account is deactivated and you are signed out.
          </p>
        </div>
        <Button variant="danger" icon={Trash2} onClick={() => setDeleteOpen(true)}>
          Delete account
        </Button>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete your account?"
        description="You'll be signed out and won't be able to use this account. Signing up again with the same email restores it."
        confirmLabel="Delete account"
        busy={deleting}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          if (!authUser) return;
          setDeleting(true);
          try {
            await softDeleteUserAccount(authUser);
            await logout();
            router.replace("/login");
          } catch {
            showToast("We couldn't delete your account. Try again.", "error");
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}

/* ---------- Page ---------- */

function Settings() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loading, user, businesses, activeBusiness } = useWorkspace();
  const requested = searchParams.get("section");
  const section: SectionId = sections.some((item) => item.id === requested)
    ? (requested as SectionId)
    : "profile";
  const [editingId, setEditingId] = useState<string | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  // On phones the sections are a scrolling tab row: keep the active tab in
  // view and fade whichever edge has more tabs beyond it.
  useEffect(() => {
    const row = tabsRef.current;
    if (!row) return;
    const update = () =>
      setEdges({
        start: row.scrollLeft > 4,
        end: row.scrollLeft + row.clientWidth < row.scrollWidth - 4,
      });
    const active = row.querySelector<HTMLElement>("[aria-current=page]");
    if (active && row.scrollWidth > row.clientWidth) {
      const target = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
      row.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
    }
    update();
    row.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      row.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [section, loading]);

  if (loading || !user) return <PageSkeleton variant="list" />;

  const editing =
    businesses.find((business) => business.id === editingId) ??
    activeBusiness ??
    businesses[0];
  const go = (id: SectionId) =>
    router.replace(`/dashboard/settings-page?section=${id}`, { scroll: false });
  const groups = [...new Set(sections.map((item) => item.group))];

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Your profile, businesses, branding and preferences." />

      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Settings sections" className="relative -mx-4 border-b border-slate-200 sm:mx-0 lg:border-0">
          <div
            ref={tabsRef}
            className="relative flex gap-1 overflow-x-auto px-2 scrollbar-none sm:px-0 lg:sticky lg:top-6 lg:flex-col lg:gap-5 lg:overflow-visible [&::-webkit-scrollbar]:hidden"
          >
            {groups.map((group) => (
              <div key={group} className="contents lg:block">
                <p className="mb-1 hidden px-2.5 text-11 font-medium uppercase tracking-wider text-slate-400 lg:block">
                  {group}
                </p>
                <ul className="contents lg:block lg:space-y-0.5">
                  {sections
                    .filter((item) => item.group === group)
                    .map((item) => {
                      const active = item.id === section;
                      return (
                        <li key={item.id} className="shrink-0">
                          <button
                            type="button"
                            onClick={() => go(item.id)}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              // Phones: underline tabs. Desktop: sidebar list.
                              "relative flex h-11 w-full items-center gap-2 whitespace-nowrap px-2.5 text-13 font-medium transition-colors lg:h-9 lg:gap-2.5 lg:rounded-lg",
                              "after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full after:transition-colors lg:after:hidden",
                              active
                                ? "text-ink after:bg-brand-600 lg:bg-slate-100"
                                : "text-slate-500 after:bg-transparent hover:text-ink lg:hover:bg-slate-50",
                            )}
                          >
                            <item.icon
                              className={cn("h-4 w-4", active ? "text-brand-600" : "text-slate-400")}
                            />
                            {item.label}
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 w-8 bg-linear-to-r from-white to-transparent transition-opacity lg:hidden",
              edges.start ? "opacity-100" : "opacity-0",
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-white to-transparent transition-opacity lg:hidden",
              edges.end ? "opacity-100" : "opacity-0",
            )}
          />
        </nav>

        <div className="min-w-0">
          {section === "profile" && <ProfileSection />}
          {section === "businesses" && (
            <BusinessesSection
              onEdit={(id, next) => {
                setEditingId(id);
                go(next);
              }}
            />
          )}
          {(section === "business" ||
            section === "branding" ||
            section === "invoice" ||
            section === "payment") &&
            editing && (
              <BusinessFields
                key={`${editing.id}-${section}-${JSON.stringify(editing).length}`}
                business={editing}
                group={section}
                onBusinessChange={setEditingId}
              />
            )}
          {section === "notifications" && <NotificationsSection />}
          {section === "account" && <AccountSection />}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <Settings />
    </Suspense>
  );
}
