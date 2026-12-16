import {
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { firebaseDb, firebaseSetupMessage } from "./firebase";

export type InvoiceTemplate = "classic" | "modern";

export type BusinessDetails = {
  name: string;
  email: string;
  phone: string;
  address: string;
  logoDataUrls: string[];
  /** Invoice accent colour, as a #rrggbb hex value. */
  accentColor: string;
  bank: string;
  accountName: string;
  accountNumber: string;
  defaultCurrency: string;
  defaultPaymentTerms: string;
  paymentInstructions: string;
  defaultTemplate: InvoiceTemplate;
};

export const defaultAccentColor = "#3d4deb";

export const emptyBusinessDetails: BusinessDetails = {
  name: "",
  email: "",
  phone: "",
  address: "",
  logoDataUrls: [],
  accentColor: defaultAccentColor,
  bank: "",
  accountName: "",
  accountNumber: "",
  defaultCurrency: "NGN",
  defaultPaymentTerms: "",
  paymentInstructions: "",
  defaultTemplate: "classic",
};

export function hasRequiredBusinessDetails(
  details: Pick<BusinessDetails, "name" | "address"> | null | undefined,
) {
  return Boolean(details?.name.trim() && details.address.trim());
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

/** Reads stored business details defensively, filling in defaults. */
export function parseBusinessDetails(value: unknown): BusinessDetails {
  if (!value || typeof value !== "object") return { ...emptyBusinessDetails };
  const details = value as Record<string, unknown>;
  return {
    name: text(details.name),
    email: text(details.email),
    phone: text(details.phone),
    address: text(details.address),
    logoDataUrls: Array.isArray(details.logoDataUrls)
      ? details.logoDataUrls
          .filter((logo: unknown): logo is string => typeof logo === "string")
          .slice(0, 3)
      : [],
    accentColor: isHexColor(details.accentColor)
      ? details.accentColor
      : defaultAccentColor,
    bank: text(details.bank),
    accountName: text(details.accountName),
    accountNumber: text(details.accountNumber),
    defaultCurrency: /^[A-Z]{3}$/.test(text(details.defaultCurrency))
      ? text(details.defaultCurrency)
      : "NGN",
    defaultPaymentTerms: text(details.defaultPaymentTerms),
    paymentInstructions: text(details.paymentInstructions),
    defaultTemplate:
      details.defaultTemplate === "modern" ? "modern" : "classic",
  };
}

export function cleanBusinessDetails(details: BusinessDetails): BusinessDetails {
  return {
    name: details.name.trim(),
    email: details.email.trim(),
    phone: details.phone.trim(),
    address: details.address.trim(),
    logoDataUrls: details.logoDataUrls.slice(0, 3),
    accentColor: isHexColor(details.accentColor)
      ? details.accentColor.toLowerCase()
      : defaultAccentColor,
    bank: details.bank.trim(),
    accountName: details.accountName.trim(),
    accountNumber: details.accountNumber.trim(),
    defaultCurrency: details.defaultCurrency,
    defaultPaymentTerms: details.defaultPaymentTerms.trim(),
    paymentInstructions: details.paymentInstructions.trim(),
    defaultTemplate: details.defaultTemplate,
  };
}

/* ---------- Preferences ---------- */

export type NotificationPreferences = {
  invoice_created: boolean;
  invoice_sent: boolean;
  invoice_paid: boolean;
  invoice_overdue: boolean;
  invoice_updated: boolean;
  client_activity: boolean;
};

export type UserPreferences = {
  notifications: NotificationPreferences;
};

export const defaultPreferences: UserPreferences = {
  notifications: {
    invoice_created: true,
    invoice_sent: true,
    invoice_paid: true,
    invoice_overdue: true,
    invoice_updated: true,
    client_activity: true,
  },
};

function parsePreferences(value: unknown): UserPreferences {
  const stored =
    value && typeof value === "object"
      ? ((value as Record<string, unknown>).notifications as
          | Record<string, unknown>
          | undefined)
      : undefined;
  const notifications = { ...defaultPreferences.notifications };
  if (stored && typeof stored === "object") {
    for (const key of Object.keys(notifications) as Array<
      keyof NotificationPreferences
    >) {
      if (typeof stored[key] === "boolean") notifications[key] = stored[key];
    }
  }
  return { notifications };
}

/* ---------- Account document ---------- */

function accountDocument(userId: string) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);
  return doc(firebaseDb, "users", userId);
}

export type AccountSnapshot = {
  businessDetails: BusinessDetails;
  preferences: UserPreferences;
  deleted: boolean;
};

/** Live view of the user's account document. */
export function subscribeToAccount(
  userId: string,
  onAccount: (account: AccountSnapshot) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    accountDocument(userId),
    (snapshot) => {
      const data = snapshot.data();
      onAccount({
        businessDetails: parseBusinessDetails(data?.businessDetails),
        preferences: parsePreferences(data?.preferences),
        deleted: data?.accountStatus === "deleted",
      });
    },
    onError,
  );
}

export async function isAccountDeleted(userId: string) {
  const snapshot = await getDoc(accountDocument(userId));
  return snapshot.exists() && snapshot.data().accountStatus === "deleted";
}

export async function getBusinessDetails(userId: string) {
  const snapshot = await getDoc(accountDocument(userId));
  return parseBusinessDetails(snapshot.data()?.businessDetails);
}

async function mergeIntoAccount(user: User, fields: Record<string, unknown>) {
  const reference = accountDocument(user.uid);
  const snapshot = await getDoc(reference);
  await setDoc(
    reference,
    {
      ...(!snapshot.exists()
        ? {
            email: user.email ?? "",
            displayName: user.displayName ?? "",
            accountStatus: "active",
            createdAt: serverTimestamp(),
          }
        : {}),
      ...fields,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function saveBusinessDetails(
  user: User,
  details: BusinessDetails,
) {
  await mergeIntoAccount(user, {
    businessDetails: cleanBusinessDetails(details),
  });
}

export async function savePreferences(
  user: User,
  preferences: UserPreferences,
) {
  await mergeIntoAccount(user, { preferences });
}

export async function saveDisplayName(user: User, displayName: string) {
  await mergeIntoAccount(user, { displayName: displayName.trim() });
}

export async function activateUserAccount(user: User, displayName?: string) {
  const reference = accountDocument(user.uid);
  const snapshot = await getDoc(reference);
  const wasDeleted =
    snapshot.exists() && snapshot.data().accountStatus === "deleted";

  await setDoc(
    reference,
    {
      email: user.email ?? "",
      displayName: displayName?.trim() || user.displayName || "",
      accountStatus: "active",
      updatedAt: serverTimestamp(),
      ...(snapshot.exists()
        ? wasDeleted
          ? { deletedAt: deleteField(), restoredAt: serverTimestamp() }
          : {}
        : { createdAt: serverTimestamp() }),
    },
    { merge: true },
  );

  return wasDeleted;
}

export async function softDeleteUserAccount(user: User) {
  const reference = accountDocument(user.uid);
  const snapshot = await getDoc(reference);

  if (!snapshot.exists()) {
    await setDoc(reference, {
      email: user.email ?? "",
      displayName: user.displayName ?? "",
      accountStatus: "active",
      createdAt: serverTimestamp(),
    });
  }

  await setDoc(
    reference,
    {
      accountStatus: "deleted",
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
