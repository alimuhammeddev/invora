"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  Eye,
  GripVertical,
  ImagePlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { PRIMARY_BUSINESS_ID, type Business } from "../../../../lib/businesses";
import { buildClientDirectory, normalizeClientName } from "../../../../lib/clients";
import {
  currencyFractionDigits,
  currencyOptions,
} from "../../../../lib/currency";
import { firebaseAuth } from "../../../../lib/firebase";
import { formatMoney } from "../../../../lib/format";
import { compressLogo } from "../../../../lib/logos";
import {
  createUserInvoice,
  todayIsoDate,
  updateUserInvoice,
  isPermissionDenied,
  type InvoiceDraftSuggestion,
  type InvoiceRecord,
  type NewInvoiceRecord,
} from "../../../../lib/invoices";
import { getBusinessDetails, hasRequiredBusinessDetails, type InvoiceTemplate } from "../../../../lib/userAccount";
import InvoiceDocument from "../../../components/invoice/InvoiceDocument";
import { useToast } from "../../../components/ToastProvider";
import { Drawer } from "../../../components/ui/overlays";
import {
  Button,
  ButtonLink,
  Card,
  ErrorNotice,
  Field,
  Segmented,
  cn,
  inputClass,
  textareaClass,
} from "../../../components/ui/primitives";
import { useWorkspace } from "../../workspace";

/* ---------- Helpers ---------- */

type Mode = "percent" | "amount";
type LineItem = { id: number; description: string; quantity: string; price: string };

const accentSwatches = ["#3d4deb", "#0b1533", "#0e7490", "#047857", "#b45309", "#be123c", "#7c3aed", "#475569"];

/** Keeps digits and one decimal point, limited to the currency's precision. */
function sanitizeAmount(value: string, fractionDigits: number) {
  const cleaned = value.replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot === -1) return cleaned;
  const normalized = `${cleaned.slice(0, dot)}.${cleaned
    .slice(dot + 1)
    .replace(/\./g, "")
    .slice(0, fractionDigits)}`;
  return normalized.startsWith(".") ? `0${normalized}` : normalized;
}

const round = (value: number, digits: number) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00`);
  date.setDate(date.getDate() + days);
  return todayIsoDate(date);
}

// No 0/O, 1/I/L, so numbers read back unambiguously over the phone or on paper.
const INVOICE_NUMBER_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** A random INV-YYYY-XXXXXX number that none of the given invoices already uses. */
export function generateInvoiceNumber(invoices: InvoiceRecord[], now = new Date()) {
  const used = new Set(invoices.map((invoice) => invoice.invoiceNumber));
  const bytes = new Uint8Array(6);
  for (;;) {
    crypto.getRandomValues(bytes);
    const code = Array.from(
      bytes,
      (byte) => INVOICE_NUMBER_ALPHABET[byte % INVOICE_NUMBER_ALPHABET.length],
    ).join("");
    const candidate = `INV-${now.getFullYear()}-${code}`;
    if (!used.has(candidate)) return candidate;
  }
}

function isSuggestion(value: unknown): value is InvoiceDraftSuggestion {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const suggestion = value as Record<string, unknown>;
  return (
    typeof suggestion.client === "string" &&
    typeof suggestion.clientEmail === "string" &&
    typeof suggestion.clientAddress === "string" &&
    typeof suggestion.dueOn === "string" &&
    typeof suggestion.currency === "string" &&
    typeof suggestion.paymentTerms === "string" &&
    typeof suggestion.tax === "number" &&
    typeof suggestion.discount === "number" &&
    Array.isArray(suggestion.items) &&
    suggestion.items.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        typeof item.description === "string" &&
        typeof item.quantity === "number" &&
        typeof item.price === "number" &&
        Number.isFinite(item.price),
    )
  );
}

function Section({
  title,
  description,
  children,
  action,
  id,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <Card id={id} className="scroll-mt-6">
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </Card>
  );
}

const assistantExamples = [
  "Website for Acme Ltd: landing page design and frontend build, £1,200 total, payable within 14 days",
  "3 days of consulting for Northwind at 450 USD a day, 7.5% VAT",
  "Monthly bookkeeping retainer for Bello Stores, ₦250,000, due end of month",
];

/* ---------- Editor ---------- */

export type EditorProps = {
  mode: "create" | "edit";
  /** The invoice being edited, or the one being duplicated. */
  source?: InvoiceRecord;
  openAssistant?: boolean;
  presetClientKey?: string;
};

export default function InvoiceEditor({
  mode,
  source,
  openAssistant = false,
  presetClientKey,
}: EditorProps) {
  const router = useRouter();
  const showToast = useToast();
  const {
    user,
    allInvoices,
    clients,
    businesses,
    activeBusiness,
    canCreateInvoices,
  } = useWorkspace();
  const directory = useMemo(
    () => buildClientDirectory(clients, allInvoices),
    [clients, allInvoices],
  );
  const presetClient = presetClientKey
    ? directory.find((client) => client.key === presetClientKey)
    : undefined;

  const initialBusiness: Business =
    (source?.businessId && businesses.find((b) => b.id === source.businessId)) ||
    activeBusiness ||
    businesses[0];
  const isEdit = mode === "edit" && source;
  const fractionFor = (code: string) => currencyFractionDigits(code) ?? 2;

  /* Form state */
  const [businessId, setBusinessId] = useState(initialBusiness.id);
  const [fromName, setFromName] = useState(source?.fromName ?? initialBusiness.name);
  const [fromAddress, setFromAddress] = useState(source?.fromAddress ?? initialBusiness.address);
  const [fromEmail, setFromEmail] = useState(source?.fromEmail ?? initialBusiness.email);
  const [fromPhone, setFromPhone] = useState(source?.fromPhone ?? initialBusiness.phone);
  const [logo, setLogo] = useState<string | null>(
    source ? (source.logoDataUrl ?? null) : (initialBusiness.logoDataUrls[0] ?? null),
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [accentColor, setAccentColor] = useState(source?.accentColor ?? initialBusiness.accentColor);
  const [template, setTemplate] = useState<InvoiceTemplate>(
    source?.template ?? initialBusiness.defaultTemplate,
  );
  // Assigned by Invora: new invoices get a random number, edits keep theirs.
  const [invoiceNumber, setInvoiceNumber] = useState(() =>
    isEdit ? source.invoiceNumber : generateInvoiceNumber(allInvoices),
  );
  const [title, setTitle] = useState(source?.title ?? "");
  const [clientId, setClientId] = useState<string | undefined>(
    source?.clientId ?? presetClient?.record?.id,
  );
  const [client, setClient] = useState(source?.client ?? presetClient?.name ?? "");
  const [clientEmail, setClientEmail] = useState(source?.clientEmail ?? presetClient?.email ?? "");
  const [clientAddress, setClientAddress] = useState(
    source?.clientAddress ?? presetClient?.address ?? "",
  );
  const today = todayIsoDate();
  const [issuedOn, setIssuedOn] = useState(isEdit ? source.issuedOn : today);
  const [dueOn, setDueOn] = useState(isEdit ? source.dueOn : addDays(today, 14));
  const [currency, setCurrency] = useState(source?.currency ?? initialBusiness.defaultCurrency);
  const [items, setItems] = useState<LineItem[]>(
    source?.items.length
      ? source.items.map((item, index) => ({
          id: index + 1,
          description: item.description,
          quantity: String(item.quantity),
          price: String(item.price),
        }))
      : [{ id: 1, description: "", quantity: "1", price: "" }],
  );
  const [taxMode, setTaxMode] = useState<Mode>(source?.taxRate !== undefined ? "percent" : source?.tax ? "amount" : "percent");
  const [taxInput, setTaxInput] = useState(
    source?.taxRate !== undefined ? String(source.taxRate) : source?.tax ? String(source.tax) : "",
  );
  const [discountMode, setDiscountMode] = useState<Mode>(
    source?.discountRate !== undefined ? "percent" : source?.discount ? "amount" : "percent",
  );
  const [discountInput, setDiscountInput] = useState(
    source?.discountRate !== undefined
      ? String(source.discountRate)
      : source?.discount
        ? String(source.discount)
        : "",
  );
  const [notes, setNotes] = useState(source?.notes ?? initialBusiness.paymentInstructions);
  const [paymentTerms, setPaymentTerms] = useState(
    source?.paymentTerms ?? initialBusiness.defaultPaymentTerms,
  );
  const [bank, setBank] = useState(source?.bank ?? initialBusiness.bank);
  const [accountName, setAccountName] = useState(source?.accountName ?? initialBusiness.accountName);
  const [account, setAccount] = useState(source?.account ?? initialBusiness.accountNumber);

  /* UI state */
  const [assistantOpen, setAssistantOpen] = useState(openAssistant && !isEdit);
  const [prompt, setPrompt] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [draftSummary, setDraftSummary] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");
  const [clientMenuOpen, setClientMenuOpen] = useState(false);
  const [currencyQuery, setCurrencyQuery] = useState("");
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const nextItemId = useRef(items.length + 1);
  const clientListId = useId();
  const currencyListId = useId();

  /* Totals */
  const digits = fractionFor(currency);
  const parsedItems = items.map((item) => ({
    description: item.description.trim(),
    quantity: Number(item.quantity) || 0,
    price: Number(item.price) || 0,
  }));
  const subtotal = round(
    parsedItems.reduce((sum, item) => sum + item.quantity * item.price, 0),
    digits,
  );
  const taxValue = Number(taxInput) || 0;
  const discountValue = Number(discountInput) || 0;
  const discountAmount = round(
    discountMode === "percent" ? (subtotal * discountValue) / 100 : discountValue,
    digits,
  );
  const taxAmount = round(
    taxMode === "percent" ? ((subtotal - discountAmount) * taxValue) / 100 : taxValue,
    digits,
  );
  const total = round(subtotal + taxAmount - discountAmount, digits);

  const record: NewInvoiceRecord = {
    invoiceNumber: invoiceNumber.trim(),
    fromName: fromName.trim(),
    fromAddress: fromAddress.trim(),
    fromEmail: fromEmail.trim() || undefined,
    fromPhone: fromPhone.trim() || undefined,
    logoDataUrl: logo ?? undefined,
    client: client.trim(),
    clientEmail: clientEmail.trim(),
    clientAddress: clientAddress.trim(),
    issuedOn,
    dueOn,
    items: parsedItems,
    subtotal,
    tax: taxAmount,
    discount: discountAmount,
    amount: total,
    paymentTerms: paymentTerms.trim(),
    currency,
    bank: bank.trim(),
    account: account.trim(),
    accountName: accountName.trim() || undefined,
    businessId,
    clientId,
    title: title.trim() || undefined,
    notes: notes.trim() || undefined,
    accentColor,
    template,
    taxRate: taxMode === "percent" && taxValue > 0 ? taxValue : undefined,
    discountRate: discountMode === "percent" && discountValue > 0 ? discountValue : undefined,
  };

  const business = businesses.find((item) => item.id === businessId) ?? initialBusiness;

  function applyBusiness(next: Business) {
    setBusinessId(next.id);
    setFromName(next.name);
    setFromAddress(next.address);
    setFromEmail(next.email);
    setFromPhone(next.phone);
    setLogo(next.logoDataUrls[0] ?? null);
    setAccentColor(next.accentColor);
    setTemplate(next.defaultTemplate);
    setBank(next.bank);
    setAccountName(next.accountName);
    setAccount(next.accountNumber);
    if (next.defaultPaymentTerms) setPaymentTerms(next.defaultPaymentTerms);
    if (next.paymentInstructions) setNotes(next.paymentInstructions);
    if (!parsedItems.some((item) => item.price > 0)) setCurrency(next.defaultCurrency);
  }

  const clientMatches = directory
    .filter((entry) =>
      normalizeClientName(entry.name).includes(normalizeClientName(client)),
    )
    .slice(0, 6);

  function chooseClient(entry: (typeof directory)[number]) {
    setClient(entry.name);
    setClientEmail(entry.email);
    setClientAddress(entry.address);
    setClientId(entry.record?.id);
    setClientMenuOpen(false);
  }

  function updateItem(id: number, changes: Partial<LineItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  /* AI assistant */
  async function runAssistant() {
    setDrafting(true);
    setError(null);
    try {
      const currentUser = firebaseAuth?.currentUser;
      if (!currentUser) throw new Error("Sign in to draft an invoice.");
      const token = await currentUser.getIdToken();
      const response = await fetch("/api/invoices/draft", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, issuedOn }),
      });
      const result: unknown = await response.json().catch(() => null);
      const body = (result ?? {}) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(
          typeof body.error === "string" ? body.error : "Could not draft this invoice. Try again.",
        );
      }
      if (!isSuggestion(body.suggestion)) {
        throw new Error("The assistant returned incomplete invoice details. Try rephrasing.");
      }
      const suggestion = body.suggestion;
      const filled: string[] = [];

      if (suggestion.client) {
        // Prefer an existing client record: contact details come from it, never invented.
        const known = directory.find(
          (entry) => normalizeClientName(entry.name) === normalizeClientName(suggestion.client),
        );
        if (known) {
          chooseClient(known);
          filled.push(`Client: ${known.name} (from your saved clients)`);
        } else {
          setClient(suggestion.client);
          setClientId(undefined);
          setClientEmail(suggestion.clientEmail);
          setClientAddress(suggestion.clientAddress);
          filled.push(`Client: ${suggestion.client} (new; add their address)`);
        }
      }
      const nextCurrency = currencyOptions.some((option) => option.code === suggestion.currency)
        ? suggestion.currency
        : currency;
      if (nextCurrency !== currency) {
        setCurrency(nextCurrency);
        filled.push(`Currency: ${nextCurrency}`);
      }
      const nextDigits = fractionFor(nextCurrency);
      if (suggestion.items.length) {
        setItems(
          suggestion.items.map((item, index) => ({
            id: index + 1,
            description: item.description,
            quantity: String(item.quantity),
            price: item.price.toFixed(nextDigits),
          })),
        );
        nextItemId.current = suggestion.items.length + 1;
        filled.push(`${suggestion.items.length} line ${suggestion.items.length === 1 ? "item" : "items"}`);
      }
      if (suggestion.dueOn) {
        setDueOn(suggestion.dueOn);
        filled.push(`Due date: ${suggestion.dueOn}`);
      }
      if (suggestion.paymentTerms) {
        setPaymentTerms(suggestion.paymentTerms);
        filled.push(`Terms: ${suggestion.paymentTerms}`);
      }
      setTaxMode("amount");
      setTaxInput(suggestion.tax ? suggestion.tax.toFixed(nextDigits) : "");
      setDiscountMode("amount");
      setDiscountInput(suggestion.discount ? suggestion.discount.toFixed(nextDigits) : "");
      if (suggestion.tax) filled.push("Tax");
      if (suggestion.discount) filled.push("Discount");
      setDraftSummary(filled);
      showToast("Draft ready. Review every field before saving.", "info");
    } catch (draftError) {
      setError(draftError instanceof Error ? draftError.message : "Could not draft this invoice.");
    } finally {
      setDrafting(false);
    }
  }

  /* Validation + save */
  function validate() {
    if (!record.fromName || !record.fromAddress)
      return "Add your business name and address.";
    if (!record.client) return "Add who this invoice is for.";
    if (!record.clientAddress) return "Add the client's address.";
    if (!issuedOn || !dueOn) return "Choose the issue and due dates.";
    if (dueOn < issuedOn) return "The due date can't be before the issue date.";
    if (!parsedItems.length || parsedItems.some((item) => !item.description))
      return "Every line item needs a description.";
    if (parsedItems.some((item) => item.quantity <= 0 || !Number.isInteger(item.quantity)))
      return "Quantities must be whole numbers above zero.";
    if (discountAmount > subtotal + taxAmount)
      return "The discount can't be larger than the subtotal plus tax.";
    if (total < 0) return "The total can't be negative.";
    return null;
  }

  function openReview() {
    // Invoices may have arrived since this page opened; never reuse a number.
    if (!isEdit && allInvoices.some((invoice) => invoice.invoiceNumber === invoiceNumber)) {
      setInvoiceNumber(generateInvoiceNumber(allInvoices));
    }
    const problem = validate();
    setError(problem);
    if (!problem) setReviewOpen(true);
  }

  async function save() {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await updateUserInvoice(user.uid, source, record);
        showToast(`${record.invoiceNumber} updated`);
        router.push(`/dashboard/invoices/${source.id}`);
      } else {
        const primary = await getBusinessDetails(user.uid);
        if (!hasRequiredBusinessDetails(primary)) {
          throw new Error("Complete your primary business name and address in Settings first.");
        }
        const id = await createUserInvoice(user.uid, record);
        showToast(`${record.invoiceNumber} created`);
        router.push(`/dashboard/invoices/${id}?created=1`);
      }
    } catch (saveError) {
      setReviewOpen(false);
      setError(
        isPermissionDenied(saveError)
          ? "Firestore blocked this save. Publish the latest firestore.rules in Firebase Console."
          : saveError instanceof Error
            ? saveError.message
            : "Could not save this invoice. Try again.",
      );
      setSaving(false);
    }
  }

  const filteredCurrencies = currencyOptions.filter(({ code, name }) =>
    `${code} ${name}`.toLowerCase().includes(currencyQuery.trim().toLowerCase()),
  );
  const preview = <InvoiceDocument invoice={record} placeholders />;

  if (!canCreateInvoices && !isEdit) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 text-brand-600">
          <Building2 className="h-5 w-5" />
        </span>
        <h1 className="mt-5 text-xl font-semibold text-ink">Set up your business first</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Invoices need your business name and address. Add them once in Settings and
          they&apos;ll be filled in on every invoice.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <ButtonLink href="/dashboard/invoices">Back to invoices</ButtonLink>
          <ButtonLink href="/dashboard/settings-page?section=businesses" variant="primary">
            Set up business
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={isEdit ? `/dashboard/invoices/${source.id}` : "/dashboard/invoices"}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {isEdit ? `Edit ${source.invoiceNumber}` : source ? "Duplicate invoice" : "New invoice"}
            </h1>
            <p className="text-13 text-slate-500">
              Changes appear in the preview as you type.
            </p>
          </div>
        </div>
        {!isEdit && (
          <Button
            icon={Sparkles}
            onClick={() => setAssistantOpen((value) => !value)}
            className={cn(assistantOpen && "border-brand-200 bg-brand-50 text-brand-700")}
          >
            AI assistant
          </Button>
        )}
      </div>

      <div className="mb-4 lg:hidden">
        <Segmented
          label="Editor view"
          value={mobileTab}
          onChange={setMobileTab}
          options={[
            { value: "edit", label: <><Pencil className="h-3.5 w-3.5" /> Edit</> },
            { value: "preview", label: <><Eye className="h-3.5 w-3.5" /> Preview</> },
          ]}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:gap-8">
        {/* ---------- Form ---------- */}
        <div className={cn("min-w-0 space-y-5", mobileTab === "preview" && "hidden lg:block")}>
          {assistantOpen && (
            <section className="animate-pop-in overflow-hidden rounded-xl border border-brand-200 bg-white">
              <div className="flex items-start justify-between gap-3 border-b border-brand-100 bg-brand-50/60 px-5 py-4">
                <div className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
                    <Wand2 className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Invoice assistant</h2>
                    <p className="mt-0.5 text-xs leading-5 text-slate-600">
                      Describe the work and Invora fills in the invoice. Nothing is saved or
                      sent until you review and confirm it.
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  icon={X}
                  aria-label="Close assistant"
                  onClick={() => setAssistantOpen(false)}
                />
              </div>
              <div className="space-y-3 p-5">
                <label htmlFor="assistant-prompt" className="sr-only">
                  Describe the invoice
                </label>
                <textarea
                  id="assistant-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && prompt.trim()) {
                      event.preventDefault();
                      void runAssistant();
                    }
                  }}
                  maxLength={8000}
                  rows={4}
                  data-autofocus
                  placeholder="e.g. Invoice John Smith for website development: landing page design and frontend build. £1,200 total, payable within 14 days."
                  className={textareaClass}
                />
                {!prompt && (
                  <div className="flex flex-wrap gap-1.5">
                    {assistantExamples.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => setPrompt(example)}
                        className="max-w-full truncate rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">Ctrl + Enter to generate</p>
                  <Button
                    variant="primary"
                    icon={Sparkles}
                    loading={drafting}
                    disabled={!prompt.trim()}
                    onClick={() => void runAssistant()}
                  >
                    {drafting ? "Drafting…" : "Generate draft"}
                  </Button>
                </div>
                {draftSummary && (
                  <div className="animate-pop-in rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <Check className="h-3.5 w-3.5" /> Draft applied. Check each field below.
                    </p>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                      {draftSummary.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {error && <ErrorNotice>{error}</ErrorNotice>}

          <Section title="From" description="The business issuing this invoice">
            <div className="space-y-4">
              {businesses.length > 1 && (
                <Field label="Business">
                  <select
                    value={businessId}
                    onChange={(event) => {
                      const next = businesses.find((item) => item.id === event.target.value);
                      if (next) applyBusiness(next);
                    }}
                    className={inputClass}
                  >
                    {businesses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name || "Unnamed business"}
                        {item.id === PRIMARY_BUSINESS_ID ? " (primary)" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Business name">
                  <input value={fromName} onChange={(e) => setFromName(e.target.value)} className={inputClass} />
                </Field>
                <Field label="Email" optional>
                  <input type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} className={inputClass} />
                </Field>
                <Field label="Address" className="sm:col-span-2">
                  <textarea rows={2} value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} className={textareaClass} />
                </Field>
              </div>

              <div>
                <p className="mb-1.5 text-13 font-medium text-slate-700">Logo</p>
                <div className="flex flex-wrap gap-2">
                  {business.logoDataUrls.map((url, index) => (
                    <button
                      key={`${url.slice(-24)}-${index}`}
                      type="button"
                      onClick={() => setLogo(url)}
                      aria-pressed={logo === url}
                      aria-label={`Use saved logo ${index + 1}`}
                      className={cn(
                        "relative flex h-14 w-20 items-center justify-center rounded-lg border bg-white p-2 transition-[border-color,box-shadow]",
                        logo === url
                          ? "border-brand-500 ring-3 ring-brand-500/15"
                          : "border-slate-200 hover:border-slate-300",
                      )}
                    >
                      <Image src={url} alt="" width={64} height={40} unoptimized className="max-h-10 w-auto object-contain" />
                      {logo === url && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  ))}
                  {logo && !business.logoDataUrls.includes(logo) && (
                    <span className="relative flex h-14 w-20 items-center justify-center rounded-lg border border-brand-500 bg-white p-2 ring-3 ring-brand-500/15">
                      <Image src={logo} alt="Uploaded logo" width={64} height={40} unoptimized className="max-h-10 w-auto object-contain" />
                    </span>
                  )}
                  <label className="flex h-14 w-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-300 text-11 font-medium text-slate-500 transition-colors hover:border-brand-400 hover:text-brand-600">
                    <ImagePlus className="h-4 w-4" />
                    {uploadingLogo ? "…" : "Upload"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (!file) return;
                        if (!file.type.startsWith("image/")) {
                          setError("Choose an image file for the logo.");
                          return;
                        }
                        setUploadingLogo(true);
                        try {
                          setLogo(await compressLogo(file));
                        } catch (logoError) {
                          setError(logoError instanceof Error ? logoError.message : "Could not use this logo.");
                        } finally {
                          setUploadingLogo(false);
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setLogo(null)}
                    aria-pressed={!logo}
                    className={cn(
                      "h-14 rounded-lg border px-3 text-xs font-medium transition-colors",
                      !logo ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-500 hover:border-slate-300",
                    )}
                  >
                    No logo
                  </button>
                </div>
                {business.logoDataUrls.length === 0 && (
                  <p className="mt-2 text-xs text-slate-500">
                    Save up to three logos in{" "}
                    <Link href="/dashboard/settings-page?section=businesses" className="font-medium text-brand-600 hover:underline">
                      business settings
                    </Link>{" "}
                    to pick them here.
                  </p>
                )}
              </div>
            </div>
          </Section>

          <Section title="Bill to" description="Pick a saved client or type a new one">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="relative sm:col-span-2">
                <Field label="Client name">
                  <div className="relative">
                    <input
                      value={client}
                      role="combobox"
                      aria-expanded={clientMenuOpen}
                      aria-controls={clientListId}
                      aria-autocomplete="list"
                      autoComplete="off"
                      onFocus={() => setClientMenuOpen(true)}
                      onBlur={() => window.setTimeout(() => setClientMenuOpen(false), 150)}
                      onChange={(event) => {
                        setClient(event.target.value);
                        setClientId(undefined);
                        setClientMenuOpen(true);
                      }}
                      placeholder="Search clients or enter a name"
                      className={cn(inputClass, "pr-9")}
                    />
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>
                </Field>
                {clientMenuOpen && clientMatches.length > 0 && (
                  <ul
                    id={clientListId}
                    role="listbox"
                    className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 animate-pop-in overflow-y-auto rounded-lg border border-slate-200 bg-white p-1"
                  >
                    {clientMatches.map((entry) => (
                      <li key={entry.key}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={clientId === entry.record?.id && !!clientId}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => chooseClient(entry)}
                          className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left hover:bg-slate-50"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-ink">{entry.name}</span>
                            <span className="block truncate text-xs text-slate-500">
                              {entry.email || entry.address || "No contact details"}
                            </span>
                          </span>
                          <span className="shrink-0 text-11 text-slate-400">
                            {entry.record ? "Saved" : `${entry.invoices.length} past`}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Field label="Email" optional hint="Used when sending the invoice by email.">
                <input type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="client@company.com" className={inputClass} />
              </Field>
              <Field label="Address">
                <textarea rows={2} value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} className={textareaClass} />
              </Field>
            </div>
          </Section>

          <Section title="Invoice details">
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Not a form control: the number is assigned by Invora and can't be changed. */}
              <div className="pointer-events-none select-none">
                <span className="mb-1.5 block text-13 font-medium text-slate-700">Invoice number</span>
                <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium tabular-nums text-slate-600">
                  {invoiceNumber}
                </div>              </div>
              <div
                className="relative"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    window.setTimeout(() => setCurrencyOpen(false), 150);
                  }
                }}
              >
                <Field label="Currency">
                  <input
                    role="combobox"
                    aria-expanded={currencyOpen}
                    aria-controls={currencyListId}
                    autoComplete="off"
                    value={
                      currencyOpen
                        ? currencyQuery
                        : `${currency} · ${currencyOptions.find((option) => option.code === currency)?.name ?? currency}`
                    }
                    onFocus={() => {
                      setCurrencyQuery("");
                      setCurrencyOpen(true);
                    }}
                    onChange={(event) => setCurrencyQuery(event.target.value)}
                    placeholder="Search currencies"
                    className={inputClass}
                  />
                </Field>
                {currencyOpen && (
                  <div id={currencyListId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 animate-pop-in overflow-y-auto rounded-lg border border-slate-200 bg-white p-1">
                    {filteredCurrencies.length ? (
                      filteredCurrencies.map((option) => (
                        <button
                          key={option.code}
                          type="button"
                          role="option"
                          aria-selected={currency === option.code}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setCurrency(option.code);
                            setCurrencyOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 aria-selected:bg-brand-50 aria-selected:text-brand-700"
                        >
                          <span className="truncate">{option.name}</span>
                          <span className="text-xs text-slate-400">{option.code}</span>
                        </button>
                      ))
                    ) : (
                      <p className="px-2.5 py-2 text-sm text-slate-500">No currencies found</p>
                    )}
                  </div>
                )}
              </div>
              <Field label="Title or description" optional className="sm:col-span-2">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Website redesign — phase 1" className={inputClass} />
              </Field>
              <Field label="Issue date">
                <input type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Due date">
                <input type="date" value={dueOn} min={issuedOn} onChange={(e) => setDueOn(e.target.value)} className={inputClass} />
              </Field>
              <div className="flex flex-wrap gap-1.5 sm:col-span-2">
                {[7, 14, 30, 60].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setDueOn(addDays(issuedOn || today, days))}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      dueOn === addDays(issuedOn || today, days)
                        ? "border-brand-200 bg-brand-50 text-brand-700"
                        : "border-slate-200 text-slate-600 hover:border-slate-300",
                    )}
                  >
                    Net {days}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section
            title="Line items"
            action={
              <span className="text-xs tabular-nums text-slate-500">
                {formatMoney(subtotal, currency)}
              </span>
            }
          >
            <div className="hidden grid-cols-[minmax(0,1fr)_72px_120px_96px_32px] gap-2 px-1 pb-2 text-xs font-medium text-slate-500 sm:grid">
              <span>Description</span>
              <span>Qty</span>
              <span>Unit price</span>
              <span className="text-right">Amount</span>
              <span />
            </div>
            <ul className="space-y-3 sm:space-y-2">
              {items.map((item, index) => {
                const lineTotal = (Number(item.quantity) || 0) * (Number(item.price) || 0);
                return (
                  <li
                    key={item.id}
                    className="grid animate-pop-in grid-cols-[minmax(0,1fr)_minmax(0,1fr)_32px] gap-2 rounded-lg border border-slate-100 p-3 sm:grid-cols-[minmax(0,1fr)_72px_120px_96px_32px] sm:items-center sm:border-0 sm:p-0"
                  >
                    <div className="col-span-3 flex items-center gap-1 sm:col-span-1">
                      <GripVertical className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" aria-hidden="true" />
                      <input
                        aria-label={`Item ${index + 1} description`}
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                        placeholder="Service or product"
                        className={inputClass}
                      />
                    </div>
                    <input
                      aria-label={`Item ${index + 1} quantity`}
                      inputMode="numeric"
                      value={item.quantity}
                      onChange={(e) => updateItem(item.id, { quantity: e.target.value.replace(/\D/g, "") })}
                      placeholder="Qty"
                      className={cn(inputClass, "tabular-nums")}
                    />
                    <input
                      aria-label={`Item ${index + 1} unit price`}
                      inputMode="decimal"
                      value={item.price}
                      onChange={(e) => updateItem(item.id, { price: sanitizeAmount(e.target.value, digits) })}
                      placeholder="0.00"
                      className={cn(inputClass, "tabular-nums")}
                    />
                    <span className="hidden truncate text-right text-sm font-medium tabular-nums text-ink sm:block">
                      {formatMoney(lineTotal, currency)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove item ${index + 1}`}
                      disabled={items.length === 1}
                      onClick={() => setItems((current) => current.filter((line) => line.id !== item.id))}
                      className="row-start-2 col-start-3 flex h-10 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 sm:row-auto sm:col-auto"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <Button
              variant="ghost"
              size="sm"
              icon={Plus}
              className="mt-3 text-brand-600 hover:bg-brand-50 hover:text-brand-700"
              onClick={() => {
                const id = nextItemId.current++;
                setItems((current) => [...current, { id, description: "", quantity: "1", price: "" }]);
              }}
            >
              Add line item
            </Button>

            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              {(
                [
                  ["Discount", discountMode, setDiscountMode, discountInput, setDiscountInput],
                  ["Tax", taxMode, setTaxMode, taxInput, setTaxInput],
                ] as const
              ).map(([label, modeValue, setModeValue, value, setValue]) => (
                <div key={label}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-13 font-medium text-slate-700">{label}</span>
                    <Segmented
                      label={`${label} type`}
                      size="sm"
                      value={modeValue}
                      onChange={(next) => {
                        setModeValue(next);
                        setValue("");
                      }}
                      options={[
                        { value: "percent", label: "%" },
                        { value: "amount", label: currency },
                      ]}
                    />
                  </div>
                  <div className="relative">
                    <input
                      aria-label={`${label} ${modeValue === "percent" ? "rate" : "amount"}`}
                      inputMode="decimal"
                      value={value}
                      onChange={(e) =>
                        setValue(sanitizeAmount(e.target.value, modeValue === "percent" ? 2 : digits))
                      }
                      placeholder="0"
                      className={cn(inputClass, "pr-10 tabular-nums")}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      {modeValue === "percent" ? "%" : currency}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Percentage tax is applied after the discount.
            </p>

            <dl className="mt-5 space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(subtotal, currency)}</dd>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">−{formatMoney(discountAmount, currency)}</dd>
                </div>
              )}
              {taxAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <dt>Tax</dt>
                  <dd className="tabular-nums">{formatMoney(taxAmount, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-ink">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatMoney(total, currency)}</dd>
              </div>
            </dl>
          </Section>

          <Section title="Payment details" description="Where and how the client should pay">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Bank" optional>
                <input value={bank} onChange={(e) => setBank(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Account name" optional>
                <input value={accountName} onChange={(e) => setAccountName(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Account number" optional>
                <input value={account} onChange={(e) => setAccount(e.target.value)} className={cn(inputClass, "tabular-nums")} />
              </Field>
              <Field label="Payment terms" optional>
                <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="e.g. Due within 14 days" className={inputClass} />
              </Field>
              <Field label="Notes and payment instructions" optional className="sm:col-span-2">
                <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Thank-you note, reference to quote, late fee policy…" className={textareaClass} />
              </Field>
            </div>
          </Section>
        </div>

        {/* ---------- Live preview ---------- */}
        <div className={cn("min-w-0", mobileTab === "edit" && "hidden lg:block")}>
          <div className="space-y-3 lg:sticky lg:top-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Accent colour">
                {accentSwatches.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    role="radio"
                    aria-checked={accentColor === swatch}
                    aria-label={`Accent ${swatch}`}
                    onClick={() => setAccentColor(swatch)}
                    className={cn(
                      "h-6 w-6 rounded-full ring-offset-2 transition-[box-shadow,transform] hover:scale-110",
                      accentColor === swatch && "ring-2 ring-slate-400",
                    )}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
                <label
                  className={cn(
                    "relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-dashed border-slate-300 ring-offset-2",
                    !accentSwatches.includes(accentColor) && "ring-2 ring-slate-400",
                  )}
                  title="Custom colour"
                  style={!accentSwatches.includes(accentColor) ? { backgroundColor: accentColor } : undefined}
                >
                  <span className="sr-only">Custom accent colour</span>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
              </div>
              <Segmented
                label="Invoice layout"
                size="sm"
                value={template}
                onChange={setTemplate}
                options={[
                  { value: "classic", label: "Classic" },
                  { value: "modern", label: "Modern" },
                ]}
              />
            </div>
            <div className="max-h-[calc(100vh-9rem)] overflow-y-auto rounded-xl bg-slate-100/70 p-3 sm:p-5">
              {preview}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-slate-200/80 bg-white lg:bottom-0 lg:left-auto lg:right-0 lg:w-[calc(100%-var(--sidebar-width,16rem))]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Total</p>
            <p className="truncate text-lg font-semibold tabular-nums text-ink">
              {formatMoney(total, currency)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ButtonLink
              href={isEdit ? `/dashboard/invoices/${source.id}` : "/dashboard/invoices"}
              variant="ghost"
              className="hidden sm:inline-flex"
            >
              Cancel
            </ButtonLink>
            <Button variant="primary" size="lg" icon={Eye} onClick={openReview}>
              Review {isEdit ? "changes" : "invoice"}
            </Button>
          </div>
        </div>
      </div>

      <Drawer
        open={reviewOpen}
        onClose={() => !saving && setReviewOpen(false)}
        title={isEdit ? "Review changes" : "Review before creating"}
        width="sm:max-w-3xl"
        footer={
          <>
            <Button onClick={() => setReviewOpen(false)} disabled={saving}>
              Keep editing
            </Button>
            <Button variant="primary" icon={Check} loading={saving} onClick={() => void save()}>
              {isEdit ? "Save changes" : "Create invoice"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 bg-slate-50 p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Client", record.client],
              ["Due", dueOn],
              ["Items", String(parsedItems.length)],
              ["Total", formatMoney(total, currency)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <p className="text-11 text-slate-500">{label}</p>
                <p className="truncate text-sm font-semibold tabular-nums text-ink">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            {isEdit
              ? "Anyone with this invoice's share link will see the updated version."
              : "Creating the invoice saves it to your account. You can send it to the client from the next screen."}
          </p>
          <InvoiceDocument invoice={record} />
        </div>
      </Drawer>
    </div>
  );
}
