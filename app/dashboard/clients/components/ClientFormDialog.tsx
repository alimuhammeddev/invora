"use client";

import { useState, type FormEvent } from "react";
import {
  emptyClientInput,
  saveClient,
  type ClientInput,
} from "../../../../lib/clients";
import { useToast } from "../../../components/ToastProvider";
import { Dialog } from "../../../components/ui/overlays";
import {
  Button,
  ErrorNotice,
  Field,
  inputClass,
  textareaClass,
} from "../../../components/ui/primitives";
import { useWorkspace } from "../../workspace";

export default function ClientFormDialog({
  open,
  onClose,
  initial,
  clientId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial?: Partial<ClientInput>;
  /** Present when editing a saved client. */
  clientId?: string;
  onSaved?: (id: string) => void;
}) {
  if (!open) return null;
  return (
    <ClientForm
      onClose={onClose}
      initial={initial}
      clientId={clientId}
      onSaved={onSaved}
    />
  );
}

function ClientForm({
  onClose,
  initial,
  clientId,
  onSaved,
}: {
  onClose: () => void;
  initial?: Partial<ClientInput>;
  clientId?: string;
  onSaved?: (id: string) => void;
}) {
  const { user } = useWorkspace();
  const showToast = useToast();
  const [form, setForm] = useState<ClientInput>({ ...emptyClientInput, ...initial });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof ClientInput) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      const id = await saveClient(user.uid, form, clientId);
      showToast(clientId ? "Client updated" : `${form.name.trim()} added`);
      onSaved?.(id);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this client.");
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={clientId ? "Edit client" : "Add client"}
      description="Saved clients can be picked when you create an invoice."
      size="lg"
      flush
    >
      <form id="client-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <ErrorNotice>{error}</ErrorNotice>
          </div>
        )}
        <Field label="Name">
          <input
            required
            data-autofocus
            value={form.name}
            onChange={(e) => set("name")(e.target.value)}
            placeholder="Contact or company name"
            className={inputClass}
          />
        </Field>
        <Field label="Company" optional>
          <input value={form.company} onChange={(e) => set("company")(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Email" optional>
          <input type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Phone" optional>
          <input type="tel" value={form.phone} onChange={(e) => set("phone")(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Billing address" className="sm:col-span-2">
          <textarea rows={2} value={form.address} onChange={(e) => set("address")(e.target.value)} className={textareaClass} />
        </Field>
        <Field label="Notes" optional className="sm:col-span-2" hint="Private to you; not shown on invoices.">
          <textarea rows={2} value={form.notes} onChange={(e) => set("notes")(e.target.value)} className={textareaClass} />
        </Field>
        <div className="-mx-6 mt-2 flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:col-span-2 sm:flex-row sm:justify-end">
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {clientId ? "Save changes" : "Add client"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
