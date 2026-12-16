import { FirebaseError } from "firebase/app";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { firebaseDb, firebaseSetupMessage } from "./firebase";
import {
  addNotificationToBatch,
  notificationData,
  recordNotification,
  userNotificationsCollection,
} from "./notifications";
import type { InvoiceTemplate } from "./userAccount";

export type InvoiceStatus = "paid" | "unpaid" | "overdue";

export type InvoiceLineItem = {
  description: string;
  quantity: number;
  price: number;
};

export type InvoiceRecord = {
  id: string;
  invoiceNumber: string;
  fromName: string;
  fromAddress: string;
  fromEmail?: string;
  fromPhone?: string;
  logoDataUrl?: string;
  client: string;
  clientEmail?: string;
  clientAddress: string;
  issuedOn: string;
  dueOn: string;
  items: InvoiceLineItem[];
  subtotal: number;
  /** Tax as a monetary amount in the invoice currency. */
  tax: number;
  /** Discount as a monetary amount in the invoice currency. */
  discount?: number;
  amount: number;
  paymentTerms?: string;
  currency: string;
  bank: string;
  account: string;
  status: InvoiceStatus;
  shareId?: string;
  createdAt?: Timestamp;
  /* Added in the redesign; older invoices may not have them. */
  businessId?: string;
  clientId?: string;
  title?: string;
  notes?: string;
  accountName?: string;
  accentColor?: string;
  template?: InvoiceTemplate;
  /** Percentage used to compute `tax`, when entered as a rate. */
  taxRate?: number;
  /** Percentage used to compute `discount`, when entered as a rate. */
  discountRate?: number;
  paidAt?: Timestamp;
  sentAt?: Timestamp;
  updatedAt?: Timestamp;
};

export type NewInvoiceRecord = Omit<
  InvoiceRecord,
  | "id"
  | "status"
  | "shareId"
  | "createdAt"
  | "paidAt"
  | "sentAt"
  | "updatedAt"
>;

export type InvoiceDraftSuggestion = {
  client: string;
  clientEmail: string;
  clientAddress: string;
  issuedOn: string;
  dueOn: string;
  items: Array<{
    description: string;
    quantity: number;
    price: number;
  }>;
  tax: number;
  discount: number;
  currency: string;
  paymentTerms: string;
};

export type PublicInvoiceRecord = Omit<
  InvoiceRecord,
  "clientEmail" | "shareId" | "createdAt"
>;

/** Optional content fields: removed from the document when cleared in an edit. */
const optionalContentKeys = [
  "logoDataUrl",
  "fromEmail",
  "fromPhone",
  "clientEmail",
  "discount",
  "paymentTerms",
  "businessId",
  "clientId",
  "title",
  "notes",
  "accountName",
  "accentColor",
  "template",
  "taxRate",
  "discountRate",
] as const;

export function todayIsoDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Firestore rejects `undefined`, so drop those keys. */
function withoutUndefined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as T;
}

function toPublicInvoice(
  invoice: Omit<InvoiceRecord, "id" | "shareId" | "createdAt"> & {
    id: string;
  },
) {
  const publicInvoice: Record<string, unknown> = { ...invoice };
  delete publicInvoice.clientEmail;
  delete publicInvoice.shareId;
  delete publicInvoice.createdAt;
  return withoutUndefined(publicInvoice);
}

function userInvoicesCollection(userId: string) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);
  return collection(firebaseDb, "users", userId, "invoices");
}

export function isPermissionDenied(error: unknown) {
  return error instanceof FirebaseError && error.code === "permission-denied";
}

export const rulesOutdatedMessage =
  "Firestore blocked this change. Publish the latest firestore.rules in Firebase Console, then try again.";

export function subscribeToUserInvoices(
  userId: string,
  onInvoices: (invoices: InvoiceRecord[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    userInvoicesCollection(userId),
    (snapshot) => {
      const invoices = snapshot.docs.map(
        (invoiceDocument) =>
          ({
            ...invoiceDocument.data(),
            id: invoiceDocument.id,
          }) as InvoiceRecord,
      );

      const today = todayIsoDate();
      for (const invoice of invoices) {
        if (invoice.status === "unpaid" && invoice.dueOn < today) {
          void markUserInvoiceOverdue(userId, invoice.id, today).catch(
            onError,
          );
        }
      }

      invoices.sort(
        (first, second) =>
          (second.createdAt?.toMillis() ?? Date.now()) -
          (first.createdAt?.toMillis() ?? Date.now()),
      );
      onInvoices(invoices);
    },
    onError,
  );
}

export async function createUserInvoice(
  userId: string,
  invoice: NewInvoiceRecord,
) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);

  const invoiceReference = doc(userInvoicesCollection(userId));
  const batch = writeBatch(firebaseDb);
  batch.set(invoiceReference, {
    ...withoutUndefined(invoice),
    status: "unpaid",
    createdAt: serverTimestamp(),
  });
  addNotificationToBatch(
    batch,
    userId,
    notificationData(
      "invoice_created",
      "Invoice created",
      `Invoice ${invoice.invoiceNumber} for ${invoice.client} was created.`,
      { id: invoiceReference.id, invoiceNumber: invoice.invoiceNumber },
    ),
  );
  await batch.commit();
  return invoiceReference.id;
}

/**
 * Replaces the content of an unpaid or overdue invoice. The public share copy,
 * if any, is rewritten in the same batch so shared links stay in step.
 */
export async function updateUserInvoice(
  userId: string,
  current: InvoiceRecord,
  changes: NewInvoiceRecord,
) {
  const db = firebaseDb;
  if (!db) throw new Error(firebaseSetupMessage);
  if (current.status === "paid") {
    throw new Error("Paid invoices cannot be edited.");
  }

  const status: InvoiceStatus =
    changes.dueOn < todayIsoDate() ? "overdue" : "unpaid";
  const content = withoutUndefined(changes);
  const cleared = Object.fromEntries(
    optionalContentKeys
      .filter((key) => content[key] === undefined && key in current)
      .map((key) => [key, deleteField()]),
  );

  const batch = writeBatch(db);
  batch.update(doc(userInvoicesCollection(userId), current.id), {
    ...content,
    ...cleared,
    status,
    updatedAt: serverTimestamp(),
  });

  if (current.shareId) {
    const merged = {
      ...current,
      ...content,
      status,
    } as InvoiceRecord;
    for (const key of Object.keys(cleared)) {
      delete (merged as Record<string, unknown>)[key];
    }
    batch.set(doc(db, "publicInvoices", current.shareId), {
      invoice: {
        ...toPublicInvoice(merged),
        updatedAt: serverTimestamp(),
      },
    });
  }

  addNotificationToBatch(
    batch,
    userId,
    notificationData(
      "invoice_updated",
      "Invoice updated",
      `Invoice ${changes.invoiceNumber} was edited.`,
      { id: current.id, invoiceNumber: changes.invoiceNumber },
    ),
  );

  try {
    await batch.commit();
  } catch (error) {
    if (isPermissionDenied(error)) throw new Error(rulesOutdatedMessage);
    throw error;
  }
}

/** Deletes invoices, their public share copies, and records the activity. */
export async function deleteUserInvoices(
  userId: string,
  invoices: InvoiceRecord[],
) {
  const db = firebaseDb;
  if (!db) throw new Error(firebaseSetupMessage);

  for (let start = 0; start < invoices.length; start += 150) {
    const batch = writeBatch(db);
    for (const invoice of invoices.slice(start, start + 150)) {
      batch.delete(doc(userInvoicesCollection(userId), invoice.id));
      if (invoice.shareId) {
        batch.delete(doc(db, "publicInvoices", invoice.shareId));
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      if (isPermissionDenied(error)) throw new Error(rulesOutdatedMessage);
      throw error;
    }
  }

  const message =
    invoices.length === 1
      ? `Invoice ${invoices[0].invoiceNumber} was deleted.`
      : `${invoices.length} invoices were deleted.`;
  await recordNotification(
    userId,
    notificationData("invoice_deleted", "Invoice deleted", message),
  ).catch(() => undefined);
}

export async function createPublicInvoiceShare(
  userId: string,
  invoice: InvoiceRecord,
) {
  const db = firebaseDb;
  if (!db) throw new Error(firebaseSetupMessage);
  if (invoice.shareId) return invoice.shareId;

  const invoiceReference = doc(db, "users", userId, "invoices", invoice.id);
  return runTransaction(db, async (transaction) => {
    // Build the copy from the stored invoice, not a possibly stale local one.
    const snapshot = await transaction.get(invoiceReference);
    if (!snapshot.exists()) throw new Error("This invoice no longer exists.");
    const stored = snapshot.data() as Omit<InvoiceRecord, "id">;
    if (stored.shareId) return stored.shareId;

    const shareReference = doc(collection(db, "publicInvoices"));
    transaction.update(invoiceReference, { shareId: shareReference.id });
    transaction.set(shareReference, publicCopy(invoice.id, stored, {}));
    return shareReference.id;
  });
}

export function publicInvoiceUrl(shareId: string) {
  return new URL(
    `/invoice/${encodeURIComponent(shareId)}`,
    window.location.origin,
  ).toString();
}

/**
 * Rewrites the public share copy from the owner's invoice plus `changes`, so
 * the two copies (which Firestore rules require to match) can never drift.
 */
function publicCopy(
  invoiceId: string,
  invoice: Omit<InvoiceRecord, "id">,
  changes: Record<string, unknown>,
) {
  return {
    invoice: toPublicInvoice({
      ...invoice,
      ...changes,
      id: invoiceId,
    } as InvoiceRecord),
  };
}

/** Records that the invoice was sent to the client. */
export async function markUserInvoiceSent(userId: string, invoiceId: string) {
  const db = firebaseDb;
  if (!db) throw new Error(firebaseSetupMessage);
  const invoiceReference = doc(userInvoicesCollection(userId), invoiceId);

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(invoiceReference);
    if (!snapshot.exists()) return;
    const invoice = snapshot.data() as Omit<InvoiceRecord, "id">;
    const changes = { sentAt: serverTimestamp() };

    transaction.update(invoiceReference, changes);
    if (invoice.shareId) {
      transaction.set(
        doc(db, "publicInvoices", invoice.shareId),
        publicCopy(invoiceId, invoice, changes),
      );
    }
    transaction.set(
      doc(userNotificationsCollection(userId)),
      notificationData(
        "invoice_sent",
        "Invoice sent",
        `Invoice ${invoice.invoiceNumber} was sent to ${invoice.client}.`,
        { id: invoiceId, invoiceNumber: invoice.invoiceNumber },
      ),
    );
  });
}

export async function getPublicInvoiceShare(shareId: string) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);

  const snapshot = await getDoc(doc(firebaseDb, "publicInvoices", shareId));
  if (!snapshot.exists()) return null;

  return snapshot.data().invoice as PublicInvoiceRecord;
}

async function writePaidStatus(
  userId: string,
  invoiceId: string,
  recordPaymentDate: boolean,
) {
  const db = firebaseDb;
  if (!db) throw new Error(firebaseSetupMessage);

  const invoiceReference = doc(db, "users", userId, "invoices", invoiceId);
  const notificationReference = doc(
    userNotificationsCollection(userId),
    `invoice-paid-${invoiceId}`,
  );

  await runTransaction(db, async (transaction) => {
    const invoiceSnapshot = await transaction.get(invoiceReference);
    if (!invoiceSnapshot.exists()) return;

    const invoice = invoiceSnapshot.data() as Omit<InvoiceRecord, "id">;
    if (invoice.status === "paid") return;

    const publicInvoiceReference = invoice.shareId
      ? doc(db, "publicInvoices", invoice.shareId)
      : null;
    const publicInvoiceSnapshot = publicInvoiceReference
      ? await transaction.get(publicInvoiceReference)
      : null;

    const changes = {
      status: "paid",
      ...(recordPaymentDate ? { paidAt: serverTimestamp() } : {}),
    };
    transaction.update(invoiceReference, changes);
    transaction.set(
      notificationReference,
      notificationData(
        "invoice_paid",
        "Payment received",
        `Invoice ${invoice.invoiceNumber} from ${invoice.client} was marked as paid.`,
        { id: invoiceId, invoiceNumber: invoice.invoiceNumber },
      ),
    );
    if (publicInvoiceReference && publicInvoiceSnapshot?.exists()) {
      transaction.set(
        publicInvoiceReference,
        publicCopy(invoiceId, invoice, changes),
      );
    }
  });
}

/** Marks an invoice paid ("paid" is the only status users set by hand). */
export async function markUserInvoicePaid(userId: string, invoiceId: string) {
  try {
    await writePaidStatus(userId, invoiceId, true);
  } catch (error) {
    // Rules published before payment dates were recorded only allow `status`.
    if (!isPermissionDenied(error)) throw error;
    await writePaidStatus(userId, invoiceId, false);
  }
}

async function markUserInvoiceOverdue(
  userId: string,
  invoiceId: string,
  today: string,
) {
  const db = firebaseDb;
  if (!db) throw new Error(firebaseSetupMessage);

  const invoiceReference = doc(db, "users", userId, "invoices", invoiceId);

  await runTransaction(db, async (transaction) => {
    const invoiceSnapshot = await transaction.get(invoiceReference);
    if (!invoiceSnapshot.exists()) return;

    const invoice = invoiceSnapshot.data() as Omit<InvoiceRecord, "id">;
    if (invoice.status !== "unpaid" || invoice.dueOn >= today) return;

    // One notification per due date, so an edited due date can alert again.
    const notificationReference = doc(
      userNotificationsCollection(userId),
      `invoice-overdue-${invoiceId}${invoice.updatedAt ? `-${invoice.dueOn}` : ""}`,
    );
    const existingNotification = await transaction.get(notificationReference);
    const publicInvoiceReference = invoice.shareId
      ? doc(db, "publicInvoices", invoice.shareId)
      : null;
    const publicInvoiceSnapshot = publicInvoiceReference
      ? await transaction.get(publicInvoiceReference)
      : null;

    transaction.update(invoiceReference, { status: "overdue" });
    if (!existingNotification.exists()) {
      transaction.set(
        notificationReference,
        notificationData(
          "invoice_overdue",
          "Invoice overdue",
          `Invoice ${invoice.invoiceNumber} for ${invoice.client} is now overdue.`,
          { id: invoiceId, invoiceNumber: invoice.invoiceNumber },
        ),
      );
    }
    if (publicInvoiceReference && publicInvoiceSnapshot?.exists()) {
      transaction.set(
        publicInvoiceReference,
        publicCopy(invoiceId, invoice, { status: "overdue" }),
      );
    }
  });
}
