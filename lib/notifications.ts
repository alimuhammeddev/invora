import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  type DocumentReference,
  type Timestamp,
  type WriteBatch,
} from "firebase/firestore";
import { firebaseDb, firebaseSetupMessage } from "./firebase";
import type { NotificationPreferences } from "./userAccount";

export type NotificationKind =
  | "invoice_created"
  | "invoice_sent"
  | "invoice_paid"
  | "invoice_overdue"
  | "invoice_updated"
  | "invoice_deleted"
  | "client_added"
  | "business_added";

export type ActivityNotification = {
  id: string;
  type: NotificationKind;
  title: string;
  message: string;
  /** Empty when the notification is not about one invoice. */
  invoiceId: string;
  invoiceNumber: string;
  read: boolean;
  createdAt?: Timestamp;
};

/** Which preference switch controls each kind of notification. */
export const notificationPreferenceFor: Record<
  NotificationKind,
  keyof NotificationPreferences
> = {
  invoice_created: "invoice_created",
  invoice_sent: "invoice_sent",
  invoice_paid: "invoice_paid",
  invoice_overdue: "invoice_overdue",
  invoice_updated: "invoice_updated",
  invoice_deleted: "invoice_updated",
  client_added: "client_activity",
  business_added: "client_activity",
};

export function userNotificationsCollection(userId: string) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);
  return collection(firebaseDb, "users", userId, "notifications");
}

export function notificationData(
  type: NotificationKind,
  title: string,
  message: string,
  invoice?: { id: string; invoiceNumber: string },
) {
  return {
    type,
    title,
    message,
    invoiceId: invoice?.id ?? "",
    invoiceNumber: invoice?.invoiceNumber ?? "",
    read: false,
    createdAt: serverTimestamp(),
  };
}

/** Adds a notification to an existing batch. */
export function addNotificationToBatch(
  batch: WriteBatch,
  userId: string,
  data: ReturnType<typeof notificationData>,
  reference: DocumentReference = doc(userNotificationsCollection(userId)),
) {
  batch.set(reference, data);
}

export async function recordNotification(
  userId: string,
  data: ReturnType<typeof notificationData>,
) {
  if (!firebaseDb) throw new Error(firebaseSetupMessage);
  const batch = writeBatch(firebaseDb);
  addNotificationToBatch(batch, userId, data);
  await batch.commit();
}

export function subscribeToUserNotifications(
  userId: string,
  onNotifications: (notifications: ActivityNotification[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    userNotificationsCollection(userId),
    (snapshot) => {
      const notifications = snapshot.docs.map(
        (notificationDocument) =>
          ({
            id: notificationDocument.id,
            invoiceId: "",
            invoiceNumber: "",
            ...notificationDocument.data(),
          }) as ActivityNotification,
      );
      notifications.sort(
        (first, second) =>
          (second.createdAt?.toMillis() ?? Date.now()) -
          (first.createdAt?.toMillis() ?? Date.now()),
      );
      onNotifications(notifications);
    },
    onError,
  );
}

async function inBatches(
  userId: string,
  notificationIds: string[],
  apply: (batch: WriteBatch, reference: DocumentReference) => void,
) {
  if (!notificationIds.length) return;
  const notifications = userNotificationsCollection(userId);

  for (let start = 0; start < notificationIds.length; start += 450) {
    const batch = writeBatch(notifications.firestore);
    for (const notificationId of notificationIds.slice(start, start + 450)) {
      apply(batch, doc(notifications, notificationId));
    }
    await batch.commit();
  }
}

export function markUserNotificationsRead(
  userId: string,
  notificationIds: string[],
) {
  return inBatches(userId, notificationIds, (batch, reference) =>
    batch.update(reference, { read: true }),
  );
}

export function deleteUserNotifications(
  userId: string,
  notificationIds: string[],
) {
  return inBatches(userId, notificationIds, (batch, reference) =>
    batch.delete(reference),
  );
}
