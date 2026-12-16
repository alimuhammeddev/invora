import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { firebaseDb, firebaseSetupMessage } from "./firebase";
import {
  cleanBusinessDetails,
  parseBusinessDetails,
  saveBusinessDetails,
  type BusinessDetails,
} from "./userAccount";

/**
 * A business profile. The primary business lives in the account document's
 * `businessDetails` field (Firestore rules require it before invoices can be
 * created); any further businesses live in `users/{uid}/businesses`.
 */
export type Business = BusinessDetails & { id: string; primary: boolean };

export const PRIMARY_BUSINESS_ID = "primary";

function businessesCollection(userId: string) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);
  return collection(firebaseDb, "users", userId, "businesses");
}

export function subscribeToExtraBusinesses(
  userId: string,
  onBusinesses: (businesses: Business[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    businessesCollection(userId),
    (snapshot) => {
      const businesses = snapshot.docs
        .map((businessDocument) => ({
          business: {
            ...parseBusinessDetails(businessDocument.data()),
            id: businessDocument.id,
            primary: false,
          },
          createdAt: businessDocument.data().createdAt?.toMillis?.() ?? Date.now(),
        }))
        .sort((first, second) => first.createdAt - second.createdAt)
        .map(({ business }) => business);
      onBusinesses(businesses);
    },
    onError,
  );
}

/** Creates or updates a business. Returns its id. */
export async function saveBusiness(
  user: User,
  business: BusinessDetails & { id?: string },
) {
  const { id, ...details } = business;
  if (id === PRIMARY_BUSINESS_ID) {
    await saveBusinessDetails(user, details);
    return PRIMARY_BUSINESS_ID;
  }

  const reference = id
    ? doc(businessesCollection(user.uid), id)
    : doc(businessesCollection(user.uid));
  await setDoc(
    reference,
    {
      ...cleanBusinessDetails(details),
      ...(id ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  return reference.id;
}

export async function deleteBusiness(userId: string, businessId: string) {
  if (businessId === PRIMARY_BUSINESS_ID) {
    throw new Error("The primary business cannot be removed.");
  }
  await deleteDoc(doc(businessesCollection(userId), businessId));
}

/* ---------- Active business (per device) ---------- */

const activeBusinessKey = (userId: string) => `invora:active-business:${userId}`;

export function readActiveBusinessId(userId: string) {
  try {
    return window.localStorage.getItem(activeBusinessKey(userId));
  } catch {
    return null;
  }
}

export function writeActiveBusinessId(userId: string, businessId: string) {
  try {
    window.localStorage.setItem(activeBusinessKey(userId), businessId);
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts the session.
  }
}

/** Invoices created before businesses existed belong to the primary one. */
export function invoiceBusinessId(invoice: { businessId?: string }) {
  return invoice.businessId ?? PRIMARY_BUSINESS_ID;
}
