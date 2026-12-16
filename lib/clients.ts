import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from "firebase/firestore";
import { firebaseDb, firebaseSetupMessage } from "./firebase";
import type { InvoiceRecord } from "./invoices";
import { isPermissionDenied, rulesOutdatedMessage } from "./invoices";
import { notificationData, recordNotification } from "./notifications";

export type ClientRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  company: string;
  notes: string;
  createdAt?: Timestamp;
};

export type ClientInput = Omit<ClientRecord, "id" | "createdAt">;

export const emptyClientInput: ClientInput = {
  name: "",
  email: "",
  phone: "",
  address: "",
  company: "",
  notes: "",
};

function clientsCollection(userId: string) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);
  return collection(firebaseDb, "users", userId, "clients");
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function subscribeToClients(
  userId: string,
  onClients: (clients: ClientRecord[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    clientsCollection(userId),
    (snapshot) => {
      onClients(
        snapshot.docs
          .map((clientDocument) => {
            const data = clientDocument.data();
            return {
              id: clientDocument.id,
              name: text(data.name),
              email: text(data.email),
              phone: text(data.phone),
              address: text(data.address),
              company: text(data.company),
              notes: text(data.notes),
              createdAt: data.createdAt as Timestamp | undefined,
            };
          })
          .sort((first, second) => first.name.localeCompare(second.name)),
      );
    },
    onError,
  );
}

function cleanClient(input: ClientInput): ClientInput {
  return {
    name: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    company: input.company.trim(),
    notes: input.notes.trim(),
  };
}

/** Creates or updates a client. Returns its id. */
export async function saveClient(
  userId: string,
  input: ClientInput,
  clientId?: string,
) {
  const client = cleanClient(input);
  if (!client.name) throw new Error("Enter the client's name.");

  const reference = clientId
    ? doc(clientsCollection(userId), clientId)
    : doc(clientsCollection(userId));
  try {
    await setDoc(
      reference,
      {
        ...client,
        ...(clientId ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    if (isPermissionDenied(error)) throw new Error(rulesOutdatedMessage);
    throw error;
  }

  if (!clientId) {
    await recordNotification(
      userId,
      notificationData(
        "client_added",
        "Client added",
        `${client.name} was added to your clients.`,
      ),
    ).catch(() => undefined);
  }
  return reference.id;
}

export async function deleteClient(userId: string, clientId: string) {
  try {
    await deleteDoc(doc(clientsCollection(userId), clientId));
  } catch (error) {
    if (isPermissionDenied(error)) throw new Error(rulesOutdatedMessage);
    throw error;
  }
}

/* ---------- Directory: saved clients merged with invoice history ---------- */

export type MoneyByCurrency = Record<string, number>;

export type ClientSummary = {
  /** URL-safe key: the saved record id, or a name-derived key. */
  key: string;
  record?: ClientRecord;
  name: string;
  email: string;
  address: string;
  phone: string;
  company: string;
  invoices: InvoiceRecord[];
  invoiced: MoneyByCurrency;
  paid: MoneyByCurrency;
  outstanding: MoneyByCurrency;
  overdueCount: number;
  lastInvoiceOn?: string;
};

export const normalizeClientName = (name: string) =>
  name.trim().toLowerCase().replace(/\s+/g, " ");

export const nameKey = (name: string) =>
  `n-${encodeURIComponent(normalizeClientName(name))}`;

function add(totals: MoneyByCurrency, currency: string, amount: number) {
  totals[currency] = (totals[currency] ?? 0) + amount;
}

export function buildClientDirectory(
  records: ClientRecord[],
  invoices: InvoiceRecord[],
): ClientSummary[] {
  const byKey = new Map<string, ClientSummary>();
  const keyByName = new Map<string, string>();
  const keyById = new Map<string, string>();

  const blank = (key: string, name: string): ClientSummary => ({
    key,
    name,
    email: "",
    address: "",
    phone: "",
    company: "",
    invoices: [],
    invoiced: {},
    paid: {},
    outstanding: {},
    overdueCount: 0,
  });

  for (const record of records) {
    const summary = {
      ...blank(record.id, record.name),
      record,
      email: record.email,
      address: record.address,
      phone: record.phone,
      company: record.company,
    };
    byKey.set(record.id, summary);
    keyById.set(record.id, record.id);
    const normalized = normalizeClientName(record.name);
    if (!keyByName.has(normalized)) keyByName.set(normalized, record.id);
  }

  for (const invoice of invoices) {
    const normalized = normalizeClientName(invoice.client);
    if (!normalized) continue;
    let key =
      (invoice.clientId && keyById.get(invoice.clientId)) ||
      keyByName.get(normalized);
    if (!key) {
      key = nameKey(invoice.client);
      keyByName.set(normalized, key);
      byKey.set(key, blank(key, invoice.client.trim()));
    }
    const summary = byKey.get(key)!;
    summary.invoices.push(invoice);
    if (!summary.record) {
      summary.email ||= invoice.clientEmail ?? "";
      summary.address ||= invoice.clientAddress;
    }
    add(summary.invoiced, invoice.currency, invoice.amount);
    if (invoice.status === "paid") {
      add(summary.paid, invoice.currency, invoice.amount);
    } else {
      add(summary.outstanding, invoice.currency, invoice.amount);
    }
    if (invoice.status === "overdue") summary.overdueCount += 1;
    if (!summary.lastInvoiceOn || invoice.issuedOn > summary.lastInvoiceOn) {
      summary.lastInvoiceOn = invoice.issuedOn;
    }
  }

  return [...byKey.values()].sort(
    (first, second) =>
      (second.lastInvoiceOn ?? "").localeCompare(first.lastInvoiceOn ?? "") ||
      first.name.localeCompare(second.name),
  );
}
