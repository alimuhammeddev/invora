"use client";

import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  PRIMARY_BUSINESS_ID,
  invoiceBusinessId,
  readActiveBusinessId,
  subscribeToExtraBusinesses,
  writeActiveBusinessId,
  type Business,
} from "../../lib/businesses";
import { subscribeToClients, type ClientRecord } from "../../lib/clients";
import { firebaseAuth, firebaseSetupMessage } from "../../lib/firebase";
import {
  isPermissionDenied,
  subscribeToUserInvoices,
  type InvoiceRecord,
} from "../../lib/invoices";
import {
  notificationPreferenceFor,
  subscribeToUserNotifications,
  type ActivityNotification,
} from "../../lib/notifications";
import {
  defaultPreferences,
  emptyBusinessDetails,
  hasRequiredBusinessDetails,
  isAccountDeleted,
  subscribeToAccount,
  type BusinessDetails,
  type UserPreferences,
} from "../../lib/userAccount";

export type WorkspaceUser = {
  uid: string;
  name: string;
  email: string;
  usesPassword: boolean;
};

type Workspace = {
  authUser: User | null;
  user: WorkspaceUser | null;
  /** True until auth and the first snapshot of each core collection arrive. */
  loading: boolean;
  setupError: string | null;
  /** Every invoice in the account. */
  allInvoices: InvoiceRecord[];
  /** Invoices for the active business, or all of them when "All businesses" is chosen. */
  invoices: InvoiceRecord[];
  showAllBusinesses: boolean;
  setShowAllBusinesses: (value: boolean) => void;
  hasMultipleBusinesses: boolean;
  invoicesError: string | null;
  notifications: ActivityNotification[];
  unreadCount: number;
  clients: ClientRecord[];
  clientsError: string | null;
  primaryBusiness: BusinessDetails;
  businesses: Business[];
  businessesError: string | null;
  activeBusiness: Business | null;
  setActiveBusinessId: (id: string) => void;
  canCreateInvoices: boolean;
  preferences: UserPreferences;
  refreshUser: () => void;
  logout: () => Promise<void>;
};

const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace() {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside the dashboard.");
  return workspace;
}

function describeLoadError(error: Error, what: string) {
  return isPermissionDenied(error)
    ? `Firestore blocked access to your ${what}. Publish the latest firestore.rules in Firebase Console.`
    : `Could not load your ${what}. Check your connection and try again.`;
}

function toWorkspaceUser(user: User): WorkspaceUser {
  const email = user.email ?? "";
  const emailName = email.split("@")[0]?.replace(/[._-]+/g, " ") ?? "";
  return {
    uid: user.uid,
    name: user.displayName?.trim() || emailName || "Account",
    email,
    usesPassword: user.providerData.some(
      (provider) => provider.providerId === "password",
    ),
  };
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [authResolved, setAuthResolved] = useState(() => !firebaseAuth);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [invoicesLoaded, setInvoicesLoaded] = useState(false);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<ActivityNotification[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [primaryBusiness, setPrimaryBusiness] =
    useState<BusinessDetails>(emptyBusinessDetails);
  const [extraBusinesses, setExtraBusinesses] = useState<Business[]>([]);
  const [businessesError, setBusinessesError] = useState<string | null>(null);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [showAllBusinesses, setShowAllBusinesses] = useState(false);
  const [activeBusinessId, setActiveBusinessIdState] = useState<string>(
    PRIMARY_BUSINESS_ID,
  );

  useEffect(() => {
    const auth = firebaseAuth;
    if (!auth) return;

    let active = true;
    let unsubscribers: Array<() => void> = [];
    const stopAll = () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      unsubscribers = [];
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      stopAll();
      setInvoices([]);
      setInvoicesLoaded(false);
      setInvoicesError(null);
      setNotifications([]);
      setClients([]);
      setExtraBusinesses([]);
      setAccountLoaded(false);

      if (!firebaseUser) {
        setAuthUser(null);
        setUser(null);
        setAuthResolved(true);
        router.replace("/login");
        return;
      }

      setAuthUser(firebaseUser);
      setUser(toWorkspaceUser(firebaseUser));
      setActiveBusinessIdState(
        readActiveBusinessId(firebaseUser.uid) ?? PRIMARY_BUSINESS_ID,
      );
      setAuthResolved(true);
      const uid = firebaseUser.uid;
      const current = () => active && auth.currentUser?.uid === uid;

      void isAccountDeleted(uid)
        .then(async (deleted) => {
          if (deleted && current()) {
            await signOut(auth);
            router.replace("/login");
          }
        })
        .catch(() => undefined);

      unsubscribers.push(
        subscribeToUserInvoices(
          uid,
          (records) => {
            if (!current()) return;
            setInvoices(records);
            setInvoicesLoaded(true);
            setInvoicesError(null);
          },
          (error) => {
            if (!current()) return;
            setInvoicesError(describeLoadError(error, "invoices"));
            setInvoicesLoaded(true);
          },
        ),
        subscribeToUserNotifications(
          uid,
          (records) => current() && setNotifications(records),
          () => current() && setNotifications([]),
        ),
        subscribeToClients(
          uid,
          (records) => {
            if (!current()) return;
            setClients(records);
            setClientsError(null);
          },
          (error) => current() && setClientsError(describeLoadError(error, "clients")),
        ),
        subscribeToExtraBusinesses(
          uid,
          (records) => {
            if (!current()) return;
            setExtraBusinesses(records);
            setBusinessesError(null);
          },
          (error) =>
            current() && setBusinessesError(describeLoadError(error, "businesses")),
        ),
        subscribeToAccount(
          uid,
          (account) => {
            if (!current()) return;
            setPrimaryBusiness(account.businessDetails);
            setPreferences(account.preferences);
            setAccountLoaded(true);
          },
          () => current() && setAccountLoaded(true),
        ),
      );
    });

    return () => {
      active = false;
      stopAll();
      unsubscribeAuth();
    };
  }, [router]);

  const businesses = useMemo<Business[]>(
    () => [
      { ...primaryBusiness, id: PRIMARY_BUSINESS_ID, primary: true },
      ...extraBusinesses,
    ],
    [primaryBusiness, extraBusinesses],
  );

  const activeBusiness =
    businesses.find((business) => business.id === activeBusinessId) ??
    businesses[0] ??
    null;

  const setActiveBusinessId = useCallback(
    (id: string) => {
      setActiveBusinessIdState(id);
      setShowAllBusinesses(false);
      if (user) writeActiveBusinessId(user.uid, id);
    },
    [user],
  );

  const hasMultipleBusinesses = businesses.length > 1;
  const scopedInvoices = useMemo(
    () =>
      !hasMultipleBusinesses || showAllBusinesses || !activeBusiness
        ? invoices
        : invoices.filter(
            (invoice) => invoiceBusinessId(invoice) === activeBusiness.id,
          ),
    [invoices, hasMultipleBusinesses, showAllBusinesses, activeBusiness],
  );

  const visibleNotifications = useMemo(
    () =>
      notifications.filter(
        (notification) =>
          preferences.notifications[
            notificationPreferenceFor[notification.type] ??
              "invoice_created"
          ] !== false,
      ),
    [notifications, preferences],
  );

  const refreshUser = useCallback(() => {
    const current = firebaseAuth?.currentUser;
    if (current) setUser(toWorkspaceUser(current));
  }, []);

  const logout = useCallback(async () => {
    if (!firebaseAuth) return;
    await signOut(firebaseAuth);
    router.replace("/login");
  }, [router]);

  const value: Workspace = {
    authUser,
    user,
    loading: !authResolved || (!!user && (!invoicesLoaded || !accountLoaded)),
    setupError: firebaseAuth ? null : firebaseSetupMessage,
    allInvoices: invoices,
    invoices: scopedInvoices,
    showAllBusinesses,
    setShowAllBusinesses,
    hasMultipleBusinesses,
    invoicesError,
    notifications: visibleNotifications,
    unreadCount: visibleNotifications.filter((notification) => !notification.read)
      .length,
    clients,
    clientsError,
    primaryBusiness,
    businesses,
    businessesError,
    activeBusiness,
    setActiveBusinessId,
    canCreateInvoices: hasRequiredBusinessDetails(primaryBusiness),
    preferences,
    refreshUser,
    logout,
  };

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}
