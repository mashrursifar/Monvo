import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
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
import { DEFAULT_CATEGORY_SEEDS } from './defaults';
import { SCHEMA_SQL } from './schema';

export function generateUuid(): string {
  return Crypto.randomUUID();
}

export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(SCHEMA_SQL);
}

export async function getActiveUser(db: SQLiteDatabase): Promise<UserProfile | null> {
  const row = await db.getFirstAsync<{
    id: string;
    email: string;
    default_currency: string;
    auth_provider: 'email' | 'google' | 'apple' | 'local';
    biometrics_enabled: number;
    onboarding_completed: number;
    created_at: string;
  }>('SELECT * FROM users ORDER BY created_at DESC LIMIT 1');

  if (!row) return null;
  return {
    ...row,
    biometrics_enabled: row.biometrics_enabled === 1,
    onboarding_completed: row.onboarding_completed === 1,
  };
}

export async function upsertLocalUser(
  db: SQLiteDatabase,
  user: {
    id: string;
    email: string;
    default_currency: string;
    auth_provider: 'email' | 'google' | 'apple' | 'local';
    onboarding_completed?: boolean;
  }
): Promise<UserProfile> {
  const existing = await db.getFirstAsync<{ id: string; biometrics_enabled: number; onboarding_completed: number; created_at: string }>(
    'SELECT id, biometrics_enabled, onboarding_completed, created_at FROM users WHERE id = ?',
    [user.id]
  );
  const now = new Date().toISOString();

  if (!existing) {
    await db.runAsync(
      `INSERT INTO users (id, email, default_currency, auth_provider, biometrics_enabled, onboarding_completed, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      [
        user.id,
        user.email.trim().toLowerCase(),
        user.default_currency.toUpperCase(),
        user.auth_provider,
        user.onboarding_completed ? 1 : 0,
        now,
      ]
    );
  } else {
    await db.runAsync(
      `UPDATE users SET email = ?, default_currency = ?, auth_provider = ? WHERE id = ?`,
      [user.email.trim().toLowerCase(), user.default_currency.toUpperCase(), user.auth_provider, user.id]
    );
  }

  await seedDefaultCategoriesIfEmpty(db, user.id);
  const loaded = await getActiveUser(db);
  return loaded!;
}

export async function markOnboardingCompleted(db: SQLiteDatabase, userId: string): Promise<void> {
  await db.runAsync('UPDATE users SET onboarding_completed = 1 WHERE id = ?', [userId]);
}

export async function setUserBiometrics(
  db: SQLiteDatabase,
  userId: string,
  enabled: boolean
): Promise<void> {
  await db.runAsync('UPDATE users SET biometrics_enabled = ? WHERE id = ?', [enabled ? 1 : 0, userId]);
}

export async function setUserCurrency(
  db: SQLiteDatabase,
  userId: string,
  currency: string
): Promise<void> {
  await db.runAsync('UPDATE users SET default_currency = ? WHERE id = ?', [
    currency.toUpperCase(),
    userId,
  ]);
}

export async function seedDefaultCategoriesIfEmpty(
  db: SQLiteDatabase,
  userId: string
): Promise<void> {
  const countRow = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM categories WHERE user_id = ?',
    [userId]
  );
  if ((countRow?.cnt ?? 0) > 0) return;

  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const seed of DEFAULT_CATEGORY_SEEDS) {
      await db.runAsync(
        `INSERT INTO categories (id, user_id, name, type, icon, color_hex, sync_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [generateUuid(), userId, seed.name, seed.type, seed.icon, seed.color_hex, now]
      );
    }
  });
}

export async function listCategories(
  db: SQLiteDatabase,
  userId: string,
  type?: CategoryType
): Promise<Category[]> {
  if (type) {
    return db.getAllAsync<Category>(
      `SELECT * FROM categories WHERE (user_id IS NULL OR user_id = ?) AND type = ? ORDER BY created_at ASC`,
      [userId, type]
    );
  }
  return db.getAllAsync<Category>(
    `SELECT * FROM categories WHERE (user_id IS NULL OR user_id = ?) ORDER BY created_at ASC`,
    [userId]
  );
}

export async function createCategory(
  db: SQLiteDatabase,
  input: { user_id: string; name: string; type: CategoryType; icon: string; color_hex: string }
): Promise<Category> {
  const id = generateUuid();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO categories (id, user_id, name, type, icon, color_hex, sync_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [id, input.user_id, input.name.trim(), input.type, input.icon, input.color_hex, now]
  );
  return {
    id,
    user_id: input.user_id,
    name: input.name.trim(),
    type: input.type,
    icon: input.icon,
    color_hex: input.color_hex,
    sync_status: 'pending',
    created_at: now,
  };
}

export async function listWalletsWithBalances(
  db: SQLiteDatabase,
  userId: string
): Promise<Wallet[]> {
  const rows = await db.getAllAsync<
    Omit<Wallet, 'is_archived'> & { is_archived: number }
  >(
    `SELECT w.id, w.user_id, w.name, w.currency, w.initial_balance_minor,
            w.icon, w.color_hex, w.is_archived, w.sync_status, w.created_at, w.updated_at,
            (w.initial_balance_minor + COALESCE(SUM(
              CASE
                WHEN t.deleted_at IS NOT NULL THEN 0
                WHEN t.type = 'income' AND t.wallet_id = w.id THEN t.amount_minor
                WHEN t.type = 'expense' AND t.wallet_id = w.id THEN -t.amount_minor
                WHEN t.type = 'transfer' AND t.wallet_id = w.id THEN -t.amount_minor
                WHEN t.type = 'transfer' AND t.target_wallet_id = w.id THEN t.amount_minor
                ELSE 0
              END
            ), 0)) AS balance_minor
     FROM wallets w
     LEFT JOIN transactions t
       ON (t.wallet_id = w.id OR t.target_wallet_id = w.id) AND t.user_id = w.user_id
     WHERE w.user_id = ? AND w.is_archived = 0
     GROUP BY w.id
     ORDER BY w.created_at ASC`,
    [userId]
  );

  return rows.map((r) => ({
    ...r,
    is_archived: r.is_archived === 1,
  }));
}

export async function createWallet(
  db: SQLiteDatabase,
  input: {
    user_id: string;
    name: string;
    currency: string;
    initial_balance_minor: number;
    icon: string;
    color_hex: string;
  }
): Promise<Wallet> {
  const id = generateUuid();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO wallets (id, user_id, name, currency, initial_balance_minor, icon, color_hex, is_archived, sync_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?, ?)`,
    [
      id,
      input.user_id,
      input.name.trim(),
      input.currency.toUpperCase(),
      Math.trunc(input.initial_balance_minor),
      input.icon,
      input.color_hex,
      now,
      now,
    ]
  );
  const all = await listWalletsWithBalances(db, input.user_id);
  return all.find((w) => w.id === id)!;
}

export async function listTransactions(
  db: SQLiteDatabase,
  userId: string,
  opts?: { walletId?: string; limit?: number; offset?: number }
): Promise<Transaction[]> {
  const params: (string | number)[] = [userId];
  let walletClause = '';
  if (opts?.walletId) {
    walletClause = 'AND (t.wallet_id = ? OR t.target_wallet_id = ?)';
    params.push(opts.walletId, opts.walletId);
  }
  const limit = opts?.limit ?? 100;
  const offset = opts?.offset ?? 0;
  params.push(limit, offset);

  return db.getAllAsync<Transaction>(
    `SELECT t.*,
            c.name AS category_name,
            c.icon AS category_icon,
            c.color_hex AS category_color,
            w.name AS wallet_name,
            w.currency AS wallet_currency,
            tw.name AS target_wallet_name
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN wallets w ON w.id = t.wallet_id
     LEFT JOIN wallets tw ON tw.id = t.target_wallet_id
     WHERE t.user_id = ? AND t.deleted_at IS NULL ${walletClause}
     ORDER BY t.occurred_at DESC, t.updated_at DESC
     LIMIT ? OFFSET ?`,
    params
  );
}

export async function createTransaction(
  db: SQLiteDatabase,
  input: {
    user_id: string;
    wallet_id: string;
    target_wallet_id?: string | null;
    category_id?: string | null;
    amount_minor: number;
    type: TransactionType;
    note?: string | null;
    occurred_at: string;
  }
): Promise<string> {
  const id = generateUuid();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO transactions (id, user_id, wallet_id, target_wallet_id, category_id, amount_minor, type, note, occurred_at, deleted_at, updated_at, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'pending')`,
    [
      id,
      input.user_id,
      input.wallet_id,
      input.target_wallet_id ?? null,
      input.category_id ?? null,
      Math.trunc(input.amount_minor),
      input.type,
      input.note?.trim() || null,
      input.occurred_at,
      now,
    ]
  );
  return id;
}

export async function updateTransaction(
  db: SQLiteDatabase,
  userId: string,
  txId: string,
  patch: {
    wallet_id?: string;
    target_wallet_id?: string | null;
    category_id?: string | null;
    amount_minor?: number;
    type?: TransactionType;
    note?: string | null;
    occurred_at?: string;
  }
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE transactions
     SET wallet_id = COALESCE(?, wallet_id),
         target_wallet_id = ?,
         category_id = ?,
         amount_minor = COALESCE(?, amount_minor),
         type = COALESCE(?, type),
         note = ?,
         occurred_at = COALESCE(?, occurred_at),
         updated_at = ?,
         sync_status = 'pending'
     WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
    [
      patch.wallet_id ?? null,
      patch.target_wallet_id !== undefined ? patch.target_wallet_id : null,
      patch.category_id !== undefined ? patch.category_id : null,
      patch.amount_minor !== undefined ? Math.trunc(patch.amount_minor) : null,
      patch.type ?? null,
      patch.note !== undefined ? patch.note?.trim() || null : null,
      patch.occurred_at ?? null,
      now,
      txId,
      userId,
    ]
  );
}

export async function softDeleteTransaction(
  db: SQLiteDatabase,
  userId: string,
  txId: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE transactions
     SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
     WHERE id = ? AND user_id = ?`,
    [now, now, txId, userId]
  );
}

export async function restoreTransaction(
  db: SQLiteDatabase,
  userId: string,
  txId: string
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE transactions
     SET deleted_at = NULL, updated_at = ?, sync_status = 'pending'
     WHERE id = ? AND user_id = ?`,
    [now, txId, userId]
  );
}

export async function createBudget(
  db: SQLiteDatabase,
  input: {
    user_id: string;
    category_id: string | null;
    wallet_id?: string | null;
    limit_minor: number;
    period: BudgetPeriod;
    start_date: string;
  }
): Promise<void> {
  await db.runAsync(
    `INSERT INTO budgets (id, user_id, category_id, wallet_id, limit_minor, period, start_date, created_at, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      generateUuid(),
      input.user_id,
      input.category_id,
      input.wallet_id ?? null,
      Math.trunc(input.limit_minor),
      input.period,
      input.start_date,
      new Date().toISOString(),
    ]
  );
}

export async function listBudgetsWithUsage(
  db: SQLiteDatabase,
  userId: string,
  now = new Date()
): Promise<BudgetWithUsage[]> {
  const rows = await db.getAllAsync<{
    id: string;
    user_id: string;
    category_id: string | null;
    category_name: string | null;
    category_color: string | null;
    wallet_id: string | null;
    limit_minor: number;
    period: BudgetPeriod;
    start_date: string;
  }>(
    `SELECT b.id, b.user_id, b.category_id, c.name AS category_name, c.color_hex AS category_color,
            b.wallet_id, b.limit_minor, b.period, b.start_date
     FROM budgets b
     LEFT JOIN categories c ON c.id = b.category_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC`,
    [userId]
  );

  const out: BudgetWithUsage[] = [];
  for (const row of rows) {
    const { startIso, endIso } = getPeriodBounds(row.period, now);
    const spentRow = await db.getFirstAsync<{ spent: number }>(
      `SELECT COALESCE(SUM(amount_minor), 0) AS spent
       FROM transactions
       WHERE user_id = ?
         AND deleted_at IS NULL
         AND type = 'expense'
         AND occurred_at >= ?
         AND occurred_at < ?
         AND (? IS NULL OR category_id = ?)
         AND (? IS NULL OR wallet_id = ?)`,
      [userId, startIso, endIso, row.category_id, row.category_id, row.wallet_id, row.wallet_id]
    );
    out.push({
      ...row,
      spent_minor: spentRow?.spent ?? 0,
    });
  }
  return out;
}

function getPeriodBounds(period: BudgetPeriod, ref: Date): { startIso: string; endIso: string } {
  if (period === 'weekly') {
    const day = ref.getDay();
    const diffToMonday = (day + 6) % 7;
    const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - diffToMonday);
    const end = new Date(start.getTime() + 7 * 86400 * 1000);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  if (period === 'yearly') {
    const start = new Date(ref.getFullYear(), 0, 1);
    const end = new Date(ref.getFullYear() + 1, 0, 1);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export async function getMonthlyBreakdown(
  db: SQLiteDatabase,
  userId: string,
  month: string
): Promise<MonthlyBreakdown> {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error(`Invalid month "${month}"`);
  }
  const year = Number(match[1]);
  const mon = Number(match[2]);
  const start = new Date(Date.UTC(year, mon - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, mon, 1, 0, 0, 0, 0));
  const startIso = start.toISOString();
  const endIso = end.toISOString();

  // Strictly exclude transfers from analytics totals
  const totalsRow = await db.getFirstAsync<{ income: number; expense: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'income' THEN amount_minor ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor ELSE 0 END), 0) AS expense
     FROM transactions
     WHERE user_id = ?
       AND deleted_at IS NULL
       AND type != 'transfer'
       AND occurred_at >= ?
       AND occurred_at < ?`,
    [userId, startIso, endIso]
  );

  const totalIncome = totalsRow?.income ?? 0;
  const totalExpense = totalsRow?.expense ?? 0;

  const catRows = await db.getAllAsync<{
    category_id: string | null;
    name: string | null;
    color_hex: string | null;
    icon: string | null;
    total_minor: number;
  }>(
    `SELECT t.category_id,
            c.name,
            c.color_hex,
            c.icon,
            SUM(t.amount_minor) AS total_minor
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = ?
       AND t.deleted_at IS NULL
       AND t.type = 'expense'
       AND t.occurred_at >= ?
       AND t.occurred_at < ?
     GROUP BY t.category_id, c.name, c.color_hex, c.icon
     ORDER BY total_minor DESC`,
    [userId, startIso, endIso]
  );

  const categories = catRows.map((row) => ({
    category_id: row.category_id,
    name: row.name ?? 'Uncategorized',
    color_hex: row.color_hex ?? '#64748B',
    icon: row.icon ?? 'pricetag-outline',
    total_minor: row.total_minor,
    percentage:
      totalExpense > 0 ? Math.round((row.total_minor * 1000) / totalExpense) / 10 : 0,
  }));

  // Group into weekly buckets (W1-W5) for clean cash-flow bar chart
  const txRows = await db.getAllAsync<{
    type: TransactionType;
    amount_minor: number;
    occurred_at: string;
  }>(
    `SELECT type, amount_minor, occurred_at
     FROM transactions
     WHERE user_id = ?
       AND deleted_at IS NULL
       AND type != 'transfer'
       AND occurred_at >= ?
       AND occurred_at < ?`,
    [userId, startIso, endIso]
  );

  const weeks = [
    { label: 'W1', income_minor: 0, expense_minor: 0 },
    { label: 'W2', income_minor: 0, expense_minor: 0 },
    { label: 'W3', income_minor: 0, expense_minor: 0 },
    { label: 'W4', income_minor: 0, expense_minor: 0 },
    { label: 'W5', income_minor: 0, expense_minor: 0 },
  ];

  for (const row of txRows) {
    const day = new Date(row.occurred_at).getUTCDate();
    const idx = Math.min(4, Math.floor((day - 1) / 7));
    if (row.type === 'income') weeks[idx].income_minor += row.amount_minor;
    if (row.type === 'expense') weeks[idx].expense_minor += row.amount_minor;
  }

  return {
    month,
    total_income_minor: totalIncome,
    total_expense_minor: totalExpense,
    net_flow_minor: totalIncome - totalExpense,
    categories,
    daily_series: weeks,
  };
}

export async function getPendingSyncCount(db: SQLiteDatabase, userId: string): Promise<number> {
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT (
       (SELECT COUNT(*) FROM wallets WHERE user_id = ? AND sync_status = 'pending') +
       (SELECT COUNT(*) FROM categories WHERE user_id = ? AND sync_status = 'pending') +
       (SELECT COUNT(*) FROM transactions WHERE user_id = ? AND sync_status = 'pending')
     ) AS cnt`,
    [userId, userId, userId]
  );
  return row?.cnt ?? 0;
}

export async function getPendingSyncPayload(db: SQLiteDatabase, userId: string) {
  const wallets = await db.getAllAsync<{
    id: string;
    name: string;
    currency: string;
    initial_balance_minor: number;
    icon: string;
    color_hex: string;
    is_archived: number;
    updated_at: string;
  }>(`SELECT * FROM wallets WHERE user_id = ? AND sync_status = 'pending'`, [userId]);

  const categories = await db.getAllAsync<Category>(
    `SELECT * FROM categories WHERE user_id = ? AND sync_status = 'pending'`,
    [userId]
  );

  const transactions = await db.getAllAsync<Transaction>(
    `SELECT * FROM transactions WHERE user_id = ? AND sync_status = 'pending'`,
    [userId]
  );

  return {
    wallets: wallets.map((w) => ({
      ...w,
      is_archived: w.is_archived === 1,
    })),
    categories,
    transactions,
  };
}

export async function markPendingSynced(
  db: SQLiteDatabase,
  userId: string,
  syncedAt: string
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE wallets SET sync_status = 'synced' WHERE user_id = ? AND sync_status = 'pending'`,
      [userId]
    );
    await db.runAsync(
      `UPDATE categories SET sync_status = 'synced' WHERE user_id = ? AND sync_status = 'pending'`,
      [userId]
    );
    await db.runAsync(
      `UPDATE transactions SET sync_status = 'synced' WHERE user_id = ? AND sync_status = 'pending'`,
      [userId]
    );
    await db.runAsync(
      `INSERT INTO sync_meta (key, value) VALUES ('last_synced_at', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [syncedAt]
    );
  });
}

export async function getLastSyncedAt(db: SQLiteDatabase): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM sync_meta WHERE key = 'last_synced_at'`
  );
  return row?.value ?? null;
}

export async function clearUserSessionData(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM budgets');
    await db.runAsync('DELETE FROM wallets');
    await db.runAsync('DELETE FROM categories');
    await db.runAsync('DELETE FROM users');
    await db.runAsync('DELETE FROM sync_meta');
  });
}
