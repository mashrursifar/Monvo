import NetInfo from '@react-native-community/netinfo';
import * as SQLite from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  clearUserSessionData,
  createBudget,
  createCategory,
  createTransaction,
  createWallet,
  generateUuid,
  getActiveUser,
  getLastSyncedAt,
  getMonthlyBreakdown,
  getPendingSyncCount,
  getPendingSyncPayload,
  initDatabase,
  listBudgetsWithUsage,
  listCategories,
  listTransactions,
  listWalletsWithBalances,
  markOnboardingCompleted,
  markPendingSynced,
  restoreTransaction,
  setUserBiometrics,
  setUserCurrency,
  softDeleteTransaction,
  updateTransaction,
  upsertLocalUser,
} from '../db/repository';
import {
  apiLogin,
  apiOAuthExchange,
  apiRegister,
  apiSyncPush,
} from '../services/apiClient';
import {
  checkBiometricSupport,
  clearAuthTokens,
  getAuthTokens,
  promptBiometricUnlock,
  saveAuthTokens,
} from '../services/authStorage';
import type {
  BudgetPeriod,
  BudgetWithUsage,
  Category,
  CategoryType,
  MonthlyBreakdown,
  Transaction,
  TransactionType,
  UserProfile,
  Wallet,
} from '../types/domain';
import { getMonthKey } from '../utils/grouping';

interface AppContextValue {
  isReady: boolean;
  isLocked: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  biometricsSupported: boolean;
  user: UserProfile | null;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: BudgetWithUsage[];
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  selectedWalletId: string | null;
  setSelectedWalletId: (id: string | null) => void;
  unlockWithBiometrics: () => Promise<boolean>;
  registerWithEmail: (email: string, password: string, currency: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithOAuth: (provider: 'google' | 'apple', email: string, idToken: string) => Promise<void>;
  continueOffline: (email?: string, currency?: string) => Promise<void>;
  completeOnboarding: (wallet: {
    name: string;
    currency: string;
    initialBalanceMinor: number;
    icon: string;
    colorHex: string;
  }) => Promise<void>;
  addTransaction: (input: {
    walletId: string;
    targetWalletId?: string | null;
    categoryId?: string | null;
    amountMinor: number;
    type: TransactionType;
    note?: string | null;
    occurredAt: string;
  }) => Promise<void>;
  editTransaction: (
    txId: string,
    patch: {
      walletId?: string;
      targetWalletId?: string | null;
      categoryId?: string | null;
      amountMinor?: number;
      type?: TransactionType;
      note?: string | null;
      occurredAt?: string;
    }
  ) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;
  undoDeleteTransaction: (txId: string) => Promise<void>;
  createNewWallet: (input: {
    name: string;
    currency: string;
    initialBalanceMinor: number;
    icon: string;
    colorHex: string;
  }) => Promise<Wallet>;
  createNewCategory: (input: {
    name: string;
    type: CategoryType;
    icon: string;
    colorHex: string;
  }) => Promise<Category>;
  createNewBudget: (input: {
    categoryId: string | null;
    walletId?: string | null;
    limitMinor: number;
    period: BudgetPeriod;
  }) => Promise<void>;
  getMonthSummary: (month: string) => Promise<MonthlyBreakdown>;
  toggleBiometrics: (enabled: boolean) => Promise<void>;
  updateDefaultCurrency: (currency: string) => Promise<void>;
  triggerSync: () => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const dbRef = useRef<SQLite.SQLiteDatabase | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [biometricsSupported, setBiometricsSupported] = useState(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithUsage[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);

  const loadLedgerState = useCallback(async (db: SQLite.SQLiteDatabase, activeUser: UserProfile | null) => {
    if (!activeUser) {
      setWallets([]);
      setCategories([]);
      setTransactions([]);
      setBudgets([]);
      setPendingSyncCount(0);
      setLastSyncedAt(null);
      return;
    }

    const [w, c, t, b, pending, syncedAt] = await Promise.all([
      listWalletsWithBalances(db, activeUser.id),
      listCategories(db, activeUser.id),
      listTransactions(db, activeUser.id, { limit: 200 }),
      listBudgetsWithUsage(db, activeUser.id),
      getPendingSyncCount(db, activeUser.id),
      getLastSyncedAt(db),
    ]);

    setWallets(w);
    setCategories(c);
    setTransactions(t);
    setBudgets(b);
    setPendingSyncCount(pending);
    setLastSyncedAt(syncedAt);
  }, []);

  const refreshAll = useCallback(async () => {
    const db = dbRef.current;
    if (!db) return;
    const active = await getActiveUser(db);
    setUser(active);
    await loadLedgerState(db, active);
  }, [loadLedgerState]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const db = await SQLite.openDatabaseAsync('monvo.db');
      dbRef.current = db;
      await initDatabase(db);
      const bioSupported = await checkBiometricSupport();
      const active = await getActiveUser(db);

      if (!mounted) return;
      setBiometricsSupported(bioSupported);
      setUser(active);
      if (active?.biometrics_enabled) {
        setIsLocked(true);
      }
      await loadLedgerState(db, active);
      setIsReady(true);
    })();

    return () => {
      mounted = false;
    };
  }, [loadLedgerState]);

  const triggerSync = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const db = dbRef.current;
    if (!db || !user) return { ok: false, message: 'No active session' };
    if (isSyncing) return { ok: false, message: 'Sync in progress' };

    const { accessToken } = await getAuthTokens();
    if (!accessToken) {
      return { ok: false, message: 'Offline mode — sign in to sync to cloud' };
    }

    setIsSyncing(true);
    try {
      const payload = await getPendingSyncPayload(db, user.id);
      const totalItems =
        payload.wallets.length + payload.categories.length + payload.transactions.length;
      if (totalItems === 0) {
        return { ok: true, message: 'Everything is up to date' };
      }
      const res = await apiSyncPush(accessToken, payload);
      await markPendingSynced(db, user.id, res.synced_at);
      await refreshAll();
      return { ok: true, message: `Synced ${totalItems} pending item(s)` };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Cloud API unreachable; saved locally',
      };
    } finally {
      setIsSyncing(false);
    }
  }, [user, isSyncing, refreshAll]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const connected = Boolean(state.isConnected);
      setIsOnline(connected);
      if (connected && user && pendingSyncCount > 0) {
        void triggerSync();
      }
    });
    return () => unsub();
  }, [user, pendingSyncCount, triggerSync]);

  const unlockWithBiometrics = useCallback(async () => {
    const ok = await promptBiometricUnlock();
    if (ok) setIsLocked(false);
    return ok;
  }, []);

  const registerWithEmail = useCallback(
    async (email: string, password: string, currency: string) => {
      const db = dbRef.current!;
      try {
        const res = await apiRegister(email, password, currency);
        await saveAuthTokens(res.access_token, res.refresh_token);
        const profile = await upsertLocalUser(db, {
          id: res.user.id,
          email: res.user.email,
          default_currency: res.user.default_currency,
          auth_provider: 'email',
          onboarding_completed: false,
        });
        setUser(profile);
        await loadLedgerState(db, profile);
      } catch (err) {
        // Only fall back to local offline registration if server is unreachable
        if (err instanceof Error && !err.message.toLowerCase().includes('already')) {
          const profile = await upsertLocalUser(db, {
            id: generateUuid(),
            email,
            default_currency: currency,
            auth_provider: 'email',
            onboarding_completed: false,
          });
          setUser(profile);
          await loadLedgerState(db, profile);
          return;
        }
        throw err;
      }
    },
    [loadLedgerState]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const db = dbRef.current!;
      const res = await apiLogin(email, password);
      await saveAuthTokens(res.access_token, res.refresh_token);
      const profile = await upsertLocalUser(db, {
        id: res.user.id,
        email: res.user.email,
        default_currency: res.user.default_currency,
        auth_provider: 'email',
        onboarding_completed: false,
      });
      setUser(profile);
      await loadLedgerState(db, profile);
    },
    [loadLedgerState]
  );

  const loginWithOAuth = useCallback(
    async (provider: 'google' | 'apple', email: string, idToken: string) => {
      const db = dbRef.current!;
      try {
        const res = await apiOAuthExchange({
          provider,
          id_token: idToken,
          email,
          default_currency: 'USD',
        });
        await saveAuthTokens(res.access_token, res.refresh_token);
        const profile = await upsertLocalUser(db, {
          id: res.user.id,
          email: res.user.email,
          default_currency: res.user.default_currency,
          auth_provider: provider,
          onboarding_completed: false,
        });
        setUser(profile);
        await loadLedgerState(db, profile);
      } catch {
        const profile = await upsertLocalUser(db, {
          id: generateUuid(),
          email,
          default_currency: 'USD',
          auth_provider: provider,
          onboarding_completed: false,
        });
        setUser(profile);
        await loadLedgerState(db, profile);
      }
    },
    [loadLedgerState]
  );

  const continueOffline = useCallback(
    async (email = 'offline@monvo.local', currency = 'USD') => {
      const db = dbRef.current!;
      const profile = await upsertLocalUser(db, {
        id: generateUuid(),
        email,
        default_currency: currency,
        auth_provider: 'local',
        onboarding_completed: false,
      });
      setUser(profile);
      await loadLedgerState(db, profile);
    },
    [loadLedgerState]
  );

  const completeOnboarding = useCallback(
    async (walletInput: {
      name: string;
      currency: string;
      initialBalanceMinor: number;
      icon: string;
      colorHex: string;
    }) => {
      const db = dbRef.current!;
      if (!user) return;
      await setUserCurrency(db, user.id, walletInput.currency);
      await createWallet(db, {
        user_id: user.id,
        name: walletInput.name,
        currency: walletInput.currency,
        initial_balance_minor: walletInput.initialBalanceMinor,
        icon: walletInput.icon,
        color_hex: walletInput.colorHex,
      });
      await markOnboardingCompleted(db, user.id);
      await refreshAll();
    },
    [user, refreshAll]
  );

  const addTransaction = useCallback(
    async (input: {
      walletId: string;
      targetWalletId?: string | null;
      categoryId?: string | null;
      amountMinor: number;
      type: TransactionType;
      note?: string | null;
      occurredAt: string;
    }) => {
      const db = dbRef.current!;
      if (!user) return;
      await createTransaction(db, {
        user_id: user.id,
        wallet_id: input.walletId,
        target_wallet_id: input.targetWalletId ?? null,
        category_id: input.categoryId ?? null,
        amount_minor: input.amountMinor,
        type: input.type,
        note: input.note ?? null,
        occurred_at: input.occurredAt,
      });
      await refreshAll();
    },
    [user, refreshAll]
  );

  const editTransaction = useCallback(
    async (
      txId: string,
      patch: {
        walletId?: string;
        targetWalletId?: string | null;
        categoryId?: string | null;
        amountMinor?: number;
        type?: TransactionType;
        note?: string | null;
        occurredAt?: string;
      }
    ) => {
      const db = dbRef.current!;
      if (!user) return;
      await updateTransaction(db, user.id, txId, {
        wallet_id: patch.walletId,
        target_wallet_id: patch.targetWalletId,
        category_id: patch.categoryId,
        amount_minor: patch.amountMinor,
        type: patch.type,
        note: patch.note,
        occurred_at: patch.occurredAt,
      });
      await refreshAll();
    },
    [user, refreshAll]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      const db = dbRef.current!;
      if (!user) return;
      await softDeleteTransaction(db, user.id, txId);
      await refreshAll();
    },
    [user, refreshAll]
  );

  const undoDeleteTransaction = useCallback(
    async (txId: string) => {
      const db = dbRef.current!;
      if (!user) return;
      await restoreTransaction(db, user.id, txId);
      await refreshAll();
    },
    [user, refreshAll]
  );

  const createNewWallet = useCallback(
    async (input: {
      name: string;
      currency: string;
      initialBalanceMinor: number;
      icon: string;
      colorHex: string;
    }) => {
      const db = dbRef.current!;
      const wallet = await createWallet(db, {
        user_id: user!.id,
        name: input.name,
        currency: input.currency,
        initial_balance_minor: input.initialBalanceMinor,
        icon: input.icon,
        color_hex: input.colorHex,
      });
      await refreshAll();
      return wallet;
    },
    [user, refreshAll]
  );

  const createNewCategory = useCallback(
    async (input: { name: string; type: CategoryType; icon: string; colorHex: string }) => {
      const db = dbRef.current!;
      const cat = await createCategory(db, {
        user_id: user!.id,
        name: input.name,
        type: input.type,
        icon: input.icon,
        color_hex: input.colorHex,
      });
      await refreshAll();
      return cat;
    },
    [user, refreshAll]
  );

  const createNewBudget = useCallback(
    async (input: {
      categoryId: string | null;
      walletId?: string | null;
      limitMinor: number;
      period: BudgetPeriod;
    }) => {
      const db = dbRef.current!;
      await createBudget(db, {
        user_id: user!.id,
        category_id: input.categoryId,
        wallet_id: input.walletId ?? null,
        limit_minor: input.limitMinor,
        period: input.period,
        start_date: new Date().toISOString().slice(0, 10),
      });
      await refreshAll();
    },
    [user, refreshAll]
  );

  const getMonthSummary = useCallback(
    async (month: string): Promise<MonthlyBreakdown> => {
      const db = dbRef.current;
      if (!db || !user) {
        return {
          month: month || getMonthKey(),
          total_income_minor: 0,
          total_expense_minor: 0,
          net_flow_minor: 0,
          categories: [],
          daily_series: [],
        };
      }
      return getMonthlyBreakdown(db, user.id, month);
    },
    [user]
  );

  const toggleBiometrics = useCallback(
    async (enabled: boolean) => {
      const db = dbRef.current!;
      if (!user) return;
      await setUserBiometrics(db, user.id, enabled);
      await refreshAll();
    },
    [user, refreshAll]
  );

  const updateDefaultCurrency = useCallback(
    async (currency: string) => {
      const db = dbRef.current!;
      if (!user) return;
      await setUserCurrency(db, user.id, currency);
      await refreshAll();
    },
    [user, refreshAll]
  );

  const signOut = useCallback(async () => {
    const db = dbRef.current!;
    await clearAuthTokens();
    await clearUserSessionData(db);
    setSelectedWalletId(null);
    setIsLocked(false);
    await refreshAll();
  }, [refreshAll]);

  return (
    <AppContext.Provider
      value={{
        isReady,
        isLocked,
        isOnline,
        isSyncing,
        biometricsSupported,
        user,
        wallets,
        categories,
        transactions,
        budgets,
        pendingSyncCount,
        lastSyncedAt,
        selectedWalletId,
        setSelectedWalletId,
        unlockWithBiometrics,
        registerWithEmail,
        loginWithEmail,
        loginWithOAuth,
        continueOffline,
        completeOnboarding,
        addTransaction,
        editTransaction,
        deleteTransaction,
        undoDeleteTransaction,
        createNewWallet,
        createNewCategory,
        createNewBudget,
        getMonthSummary,
        toggleBiometrics,
        updateDefaultCurrency,
        triggerSync,
        signOut,
        refreshAll,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
