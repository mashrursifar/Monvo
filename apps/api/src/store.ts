import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { DEFAULT_CATEGORIES } from './defaults.js';
import type {
  BudgetPeriod,
  BudgetRecord,
  CategoryRecord,
  CategoryType,
  TransactionRecord,
  TransactionType,
  UserRecord,
  WalletRecord,
  WalletWithBalance,
} from './types.js';

export interface CreateUserInput {
  email: string;
  password_hash: string;
  default_currency?: string;
  oauth_provider?: string | null;
  oauth_subject?: string | null;
}

export interface CreateWalletInput {
  id?: string;
  user_id: string;
  name: string;
  currency: string;
  initial_balance_minor: number;
  icon: string;
  color_hex: string;
}

export interface UpdateWalletInput {
  name?: string;
  icon?: string;
  color_hex?: string;
  is_archived?: boolean;
}

export interface CreateCategoryInput {
  id?: string;
  user_id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color_hex: string;
}

export interface UpsertTransactionInput {
  id?: string;
  user_id: string;
  wallet_id: string;
  target_wallet_id?: string | null;
  category_id?: string | null;
  amount_minor: number;
  type: TransactionType;
  note?: string | null;
  occurred_at: string;
  deleted_at?: string | null;
  updated_at?: string;
}

export interface ListTransactionsFilter {
  user_id: string;
  wallet_id?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface CreateBudgetInput {
  id?: string;
  user_id: string;
  category_id?: string | null;
  wallet_id?: string | null;
  limit_minor: number;
  period: BudgetPeriod;
  start_date: string;
}

export interface BudgetWithUsage extends BudgetRecord {
  spent_minor: number;
}

export interface AnalyticsSummary {
  month: string;
  total_income_minor: number;
  total_expense_minor: number;
  net_flow_minor: number;
  categories: Array<{
    category_id: string | null;
    name: string;
    color_hex: string;
    icon: string;
    total_minor: number;
  }>;
}

export interface SyncPushPayload {
  wallets?: Array<CreateWalletInput & { is_archived?: boolean; updated_at?: string }>;
  categories?: CreateCategoryInput[];
  transactions?: UpsertTransactionInput[];
}

export interface DataStore {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUserWithDefaultCategories(input: CreateUserInput): Promise<UserRecord>;
  listWalletsWithBalances(userId: string): Promise<WalletWithBalance[]>;
  createWallet(input: CreateWalletInput): Promise<WalletWithBalance>;
  updateWallet(userId: string, walletId: string, input: UpdateWalletInput): Promise<WalletWithBalance | null>;
  listCategories(userId: string): Promise<CategoryRecord[]>;
  createCategory(input: CreateCategoryInput): Promise<CategoryRecord>;
  listTransactions(filter: ListTransactionsFilter): Promise<TransactionRecord[]>;
  createTransaction(input: UpsertTransactionInput): Promise<TransactionRecord>;
  updateTransaction(
    userId: string,
    txId: string,
    patch: Partial<UpsertTransactionInput>
  ): Promise<TransactionRecord | null>;
  softDeleteTransaction(userId: string, txId: string): Promise<TransactionRecord | null>;
  listBudgetsWithUsage(userId: string, nowIso?: string): Promise<BudgetWithUsage[]>;
  createBudget(input: CreateBudgetInput): Promise<BudgetWithUsage>;
  getAnalyticsSummary(userId: string, month: string): Promise<AnalyticsSummary>;
  syncPush(userId: string, payload: SyncPushPayload): Promise<{ synced_at: string }>;
  syncPull(
    userId: string,
    sinceIso: string
  ): Promise<{
    wallets: WalletRecord[];
    categories: CategoryRecord[];
    transactions: TransactionRecord[];
    synced_at: string;
  }>;
}

function computeWalletBalanceMinor(wallet: WalletRecord, transactions: TransactionRecord[]): number {
  let balance = wallet.initial_balance_minor;
  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue;
    if (tx.type === 'income' && tx.wallet_id === wallet.id) {
      balance += tx.amount_minor;
    } else if (tx.type === 'expense' && tx.wallet_id === wallet.id) {
      balance -= tx.amount_minor;
    } else if (tx.type === 'transfer') {
      if (tx.wallet_id === wallet.id) {
        balance -= tx.amount_minor;
      }
      if (tx.target_wallet_id === wallet.id) {
        balance += tx.amount_minor;
      }
    }
  }
  return balance;
}

function monthBounds(month: string): { startIso: string; endIso: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error('Invalid month format; expected YYYY-MM');
  }
  const year = Number(match[1]);
  const mon = Number(match[2]);
  const start = new Date(Date.UTC(year, mon - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, mon, 1, 0, 0, 0, 0));
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function getBudgetWindow(period: BudgetPeriod, referenceIso: string): { startIso: string; endIso: string } {
  const ref = new Date(referenceIso);
  if (period === 'weekly') {
    const day = ref.getUTCDay();
    const diffToMonday = (day + 6) % 7;
    const start = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate() - diffToMonday));
    const end = new Date(start.getTime() + 7 * 86400 * 1000);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  if (period === 'yearly') {
    const start = new Date(Date.UTC(ref.getUTCFullYear(), 0, 1));
    const end = new Date(Date.UTC(ref.getUTCFullYear() + 1, 0, 1));
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  const start = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 1));
  const end = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 1));
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export class MemoryDataStore implements DataStore {
  private users: UserRecord[] = [];
  private wallets: WalletRecord[] = [];
  private categories: CategoryRecord[] = [];
  private transactions: TransactionRecord[] = [];
  private budgets: BudgetRecord[] = [];

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    return this.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async createUserWithDefaultCategories(input: CreateUserInput): Promise<UserRecord> {
    const now = new Date().toISOString();
    const user: UserRecord = {
      id: randomUUID(),
      email: input.email.trim().toLowerCase(),
      password_hash: input.password_hash,
      oauth_provider: input.oauth_provider ?? null,
      oauth_subject: input.oauth_subject ?? null,
      default_currency: (input.default_currency ?? 'USD').toUpperCase(),
      created_at: now,
      updated_at: now,
    };
    this.users.push(user);

    for (const seed of DEFAULT_CATEGORIES) {
      this.categories.push({
        id: randomUUID(),
        user_id: user.id,
        name: seed.name,
        type: seed.type,
        icon: seed.icon,
        color_hex: seed.color_hex,
        created_at: now,
      });
    }

    return user;
  }

  async listWalletsWithBalances(userId: string): Promise<WalletWithBalance[]> {
    const userWallets = this.wallets.filter((w) => w.user_id === userId);
    const userTxs = this.transactions.filter((t) => t.user_id === userId);
    return userWallets.map((w) => ({
      ...w,
      balance_minor: computeWalletBalanceMinor(w, userTxs),
    }));
  }

  async createWallet(input: CreateWalletInput): Promise<WalletWithBalance> {
    const now = new Date().toISOString();
    const wallet: WalletRecord = {
      id: input.id ?? randomUUID(),
      user_id: input.user_id,
      name: input.name,
      currency: input.currency.toUpperCase(),
      initial_balance_minor: input.initial_balance_minor,
      icon: input.icon,
      color_hex: input.color_hex,
      is_archived: false,
      created_at: now,
      updated_at: now,
    };
    this.wallets.push(wallet);
    const userTxs = this.transactions.filter((t) => t.user_id === input.user_id);
    return {
      ...wallet,
      balance_minor: computeWalletBalanceMinor(wallet, userTxs),
    };
  }

  async updateWallet(
    userId: string,
    walletId: string,
    input: UpdateWalletInput
  ): Promise<WalletWithBalance | null> {
    const wallet = this.wallets.find((w) => w.id === walletId && w.user_id === userId);
    if (!wallet) return null;
    if (input.name !== undefined) wallet.name = input.name;
    if (input.icon !== undefined) wallet.icon = input.icon;
    if (input.color_hex !== undefined) wallet.color_hex = input.color_hex;
    if (input.is_archived !== undefined) wallet.is_archived = input.is_archived;
    wallet.updated_at = new Date().toISOString();
    const userTxs = this.transactions.filter((t) => t.user_id === userId);
    return {
      ...wallet,
      balance_minor: computeWalletBalanceMinor(wallet, userTxs),
    };
  }

  async listCategories(userId: string): Promise<CategoryRecord[]> {
    return this.categories.filter((c) => c.user_id === null || c.user_id === userId);
  }

  async createCategory(input: CreateCategoryInput): Promise<CategoryRecord> {
    const cat: CategoryRecord = {
      id: input.id ?? randomUUID(),
      user_id: input.user_id,
      name: input.name,
      type: input.type,
      icon: input.icon,
      color_hex: input.color_hex,
      created_at: new Date().toISOString(),
    };
    this.categories.push(cat);
    return cat;
  }

  async listTransactions(filter: ListTransactionsFilter): Promise<TransactionRecord[]> {
    let rows = this.transactions.filter(
      (t) => t.user_id === filter.user_id && t.deleted_at === null
    );
    if (filter.wallet_id) {
      rows = rows.filter(
        (t) => t.wallet_id === filter.wallet_id || t.target_wallet_id === filter.wallet_id
      );
    }
    if (filter.from) {
      rows = rows.filter((t) => t.occurred_at >= filter.from!);
    }
    if (filter.to) {
      rows = rows.filter((t) => t.occurred_at < filter.to!);
    }
    rows.sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : a.occurred_at > b.occurred_at ? -1 : 0));
    const offset = filter.offset ?? 0;
    const limit = filter.limit ?? 50;
    return rows.slice(offset, offset + limit);
  }

  async createTransaction(input: UpsertTransactionInput): Promise<TransactionRecord> {
    const now = new Date().toISOString();
    const tx: TransactionRecord = {
      id: input.id ?? randomUUID(),
      user_id: input.user_id,
      wallet_id: input.wallet_id,
      target_wallet_id: input.target_wallet_id ?? null,
      category_id: input.category_id ?? null,
      amount_minor: input.amount_minor,
      type: input.type,
      note: input.note ?? null,
      occurred_at: input.occurred_at,
      deleted_at: input.deleted_at ?? null,
      updated_at: input.updated_at ?? now,
    };
    this.transactions.push(tx);
    return tx;
  }

  async updateTransaction(
    userId: string,
    txId: string,
    patch: Partial<UpsertTransactionInput>
  ): Promise<TransactionRecord | null> {
    const tx = this.transactions.find((t) => t.id === txId && t.user_id === userId && t.deleted_at === null);
    if (!tx) return null;
    if (patch.wallet_id !== undefined) tx.wallet_id = patch.wallet_id;
    if (patch.target_wallet_id !== undefined) tx.target_wallet_id = patch.target_wallet_id;
    if (patch.category_id !== undefined) tx.category_id = patch.category_id;
    if (patch.amount_minor !== undefined) tx.amount_minor = patch.amount_minor;
    if (patch.type !== undefined) tx.type = patch.type;
    if (patch.note !== undefined) tx.note = patch.note;
    if (patch.occurred_at !== undefined) tx.occurred_at = patch.occurred_at;
    tx.updated_at = new Date().toISOString();
    return tx;
  }

  async softDeleteTransaction(userId: string, txId: string): Promise<TransactionRecord | null> {
    const tx = this.transactions.find((t) => t.id === txId && t.user_id === userId);
    if (!tx) return null;
    const now = new Date().toISOString();
    tx.deleted_at = tx.deleted_at ?? now;
    tx.updated_at = now;
    return tx;
  }

  async listBudgetsWithUsage(userId: string, nowIso = new Date().toISOString()): Promise<BudgetWithUsage[]> {
    const userBudgets = this.budgets.filter((b) => b.user_id === userId);
    return userBudgets.map((b) => {
      const { startIso, endIso } = getBudgetWindow(b.period, nowIso);
      let spent = 0;
      for (const tx of this.transactions) {
        if (tx.user_id !== userId || tx.deleted_at !== null) continue;
        if (tx.type !== 'expense') continue; // Exclude transfers and income
        if (tx.occurred_at < startIso || tx.occurred_at >= endIso) continue;
        if (b.category_id && tx.category_id !== b.category_id) continue;
        if (b.wallet_id && tx.wallet_id !== b.wallet_id) continue;
        spent += tx.amount_minor;
      }
      return { ...b, spent_minor: spent };
    });
  }

  async createBudget(input: CreateBudgetInput): Promise<BudgetWithUsage> {
    const budget: BudgetRecord = {
      id: input.id ?? randomUUID(),
      user_id: input.user_id,
      category_id: input.category_id ?? null,
      wallet_id: input.wallet_id ?? null,
      limit_minor: input.limit_minor,
      period: input.period,
      start_date: input.start_date,
      created_at: new Date().toISOString(),
    };
    this.budgets.push(budget);
    const all = await this.listBudgetsWithUsage(input.user_id);
    return all.find((b) => b.id === budget.id)!;
  }

  async getAnalyticsSummary(userId: string, month: string): Promise<AnalyticsSummary> {
    const { startIso, endIso } = monthBounds(month);
    let totalIncome = 0;
    let totalExpense = 0;
    const categoryTotals = new Map<string, number>();

    for (const tx of this.transactions) {
      if (tx.user_id !== userId || tx.deleted_at !== null) continue;
      if (tx.type === 'transfer') continue; // Always exclude transfers
      if (tx.occurred_at < startIso || tx.occurred_at >= endIso) continue;

      if (tx.type === 'income') {
        totalIncome += tx.amount_minor;
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount_minor;
        const key = tx.category_id ?? '__uncategorized__';
        categoryTotals.set(key, (categoryTotals.get(key) ?? 0) + tx.amount_minor);
      }
    }

    const categoriesList = await this.listCategories(userId);
    const catMap = new Map(categoriesList.map((c) => [c.id, c]));

    const categories = Array.from(categoryTotals.entries())
      .map(([catKey, total_minor]) => {
        const cat = catKey === '__uncategorized__' ? undefined : catMap.get(catKey);
        return {
          category_id: cat ? cat.id : null,
          name: cat ? cat.name : 'Uncategorized',
          color_hex: cat ? cat.color_hex : '#64748B',
          icon: cat ? cat.icon : 'tag',
          total_minor,
        };
      })
      .sort((a, b) => b.total_minor - a.total_minor);

    return {
      month,
      total_income_minor: totalIncome,
      total_expense_minor: totalExpense,
      net_flow_minor: totalIncome - totalExpense,
      categories,
    };
  }

  async syncPush(userId: string, payload: SyncPushPayload): Promise<{ synced_at: string }> {
    const syncedAt = new Date().toISOString();

    for (const w of payload.wallets ?? []) {
      const id = w.id ?? randomUUID();
      const existing = this.wallets.find((item) => item.id === id && item.user_id === userId);
      const incomingUpdated = w.updated_at ?? syncedAt;
      if (!existing) {
        this.wallets.push({
          id,
          user_id: userId,
          name: w.name,
          currency: w.currency.toUpperCase(),
          initial_balance_minor: w.initial_balance_minor,
          icon: w.icon,
          color_hex: w.color_hex,
          is_archived: w.is_archived ?? false,
          created_at: syncedAt,
          updated_at: incomingUpdated,
        });
      } else if (incomingUpdated >= existing.updated_at) {
        existing.name = w.name;
        existing.currency = w.currency.toUpperCase();
        existing.initial_balance_minor = w.initial_balance_minor;
        existing.icon = w.icon;
        existing.color_hex = w.color_hex;
        existing.is_archived = w.is_archived ?? existing.is_archived;
        existing.updated_at = incomingUpdated;
      }
    }

    for (const c of payload.categories ?? []) {
      const id = c.id ?? randomUUID();
      const existing = this.categories.find((item) => item.id === id && item.user_id === userId);
      if (!existing) {
        this.categories.push({
          id,
          user_id: userId,
          name: c.name,
          type: c.type,
          icon: c.icon,
          color_hex: c.color_hex,
          created_at: syncedAt,
        });
      }
    }

    for (const tx of payload.transactions ?? []) {
      const id = tx.id ?? randomUUID();
      const incomingUpdated = tx.updated_at ?? syncedAt;
      const existing = this.transactions.find((item) => item.id === id && item.user_id === userId);
      if (!existing) {
        this.transactions.push({
          id,
          user_id: userId,
          wallet_id: tx.wallet_id,
          target_wallet_id: tx.target_wallet_id ?? null,
          category_id: tx.category_id ?? null,
          amount_minor: tx.amount_minor,
          type: tx.type,
          note: tx.note ?? null,
          occurred_at: tx.occurred_at,
          deleted_at: tx.deleted_at ?? null,
          updated_at: incomingUpdated,
        });
      } else if (incomingUpdated >= existing.updated_at) {
        existing.wallet_id = tx.wallet_id;
        existing.target_wallet_id = tx.target_wallet_id ?? null;
        existing.category_id = tx.category_id ?? null;
        existing.amount_minor = tx.amount_minor;
        existing.type = tx.type;
        existing.note = tx.note ?? null;
        existing.occurred_at = tx.occurred_at;
        existing.deleted_at = tx.deleted_at ?? null;
        existing.updated_at = incomingUpdated;
      }
    }

    return { synced_at: syncedAt };
  }

  async syncPull(userId: string, sinceIso: string) {
    const syncedAt = new Date().toISOString();
    return {
      wallets: this.wallets.filter((w) => w.user_id === userId && w.updated_at > sinceIso),
      categories: this.categories.filter((c) => c.user_id === userId && c.created_at > sinceIso),
      transactions: this.transactions.filter((t) => t.user_id === userId && t.updated_at > sinceIso),
      synced_at: syncedAt,
    };
  }
}

export class PostgresDataStore implements DataStore {
  constructor(private readonly pool: Pool) {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.pool.query<UserRecord>(
      `SELECT id, email, password_hash, oauth_provider, oauth_subject, default_currency,
              created_at::text, updated_at::text
       FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email.trim()]
    );
    return res.rows[0] ?? null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const res = await this.pool.query<UserRecord>(
      `SELECT id, email, password_hash, oauth_provider, oauth_subject, default_currency,
              created_at::text, updated_at::text
       FROM users WHERE id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0] ?? null;
  }

  async createUserWithDefaultCategories(input: CreateUserInput): Promise<UserRecord> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const userRes = await client.query<UserRecord>(
        `INSERT INTO users (email, password_hash, oauth_provider, oauth_subject, default_currency)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, email, password_hash, oauth_provider, oauth_subject, default_currency,
                   created_at::text, updated_at::text`,
        [
          input.email.trim().toLowerCase(),
          input.password_hash,
          input.oauth_provider ?? null,
          input.oauth_subject ?? null,
          (input.default_currency ?? 'USD').toUpperCase(),
        ]
      );
      const user = userRes.rows[0];

      for (const seed of DEFAULT_CATEGORIES) {
        await client.query(
          `INSERT INTO categories (user_id, name, type, icon, color_hex)
           VALUES ($1, $2, $3, $4, $5)`,
          [user.id, seed.name, seed.type, seed.icon, seed.color_hex]
        );
      }

      await client.query('COMMIT');
      return user;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listWalletsWithBalances(userId: string): Promise<WalletWithBalance[]> {
    const res = await this.pool.query<WalletWithBalance & { initial_balance_minor: string; balance_minor: string }>(
      `SELECT w.id, w.user_id, w.name, w.currency, w.initial_balance_minor::text,
              w.icon, w.color_hex, w.is_archived, w.created_at::text, w.updated_at::text,
              (w.initial_balance_minor + COALESCE(SUM(
                CASE
                  WHEN t.deleted_at IS NOT NULL THEN 0
                  WHEN t.type = 'income' AND t.wallet_id = w.id THEN t.amount_minor
                  WHEN t.type = 'expense' AND t.wallet_id = w.id THEN -t.amount_minor
                  WHEN t.type = 'transfer' AND t.wallet_id = w.id THEN -t.amount_minor
                  WHEN t.type = 'transfer' AND t.target_wallet_id = w.id THEN t.amount_minor
                  ELSE 0
                END
              ), 0))::text AS balance_minor
       FROM wallets w
       LEFT JOIN transactions t
         ON (t.wallet_id = w.id OR t.target_wallet_id = w.id) AND t.user_id = w.user_id
       WHERE w.user_id = $1
       GROUP BY w.id
       ORDER BY w.created_at ASC`,
      [userId]
    );
    return res.rows.map((r) => ({
      ...r,
      initial_balance_minor: Number(r.initial_balance_minor),
      balance_minor: Number(r.balance_minor),
    }));
  }

  async createWallet(input: CreateWalletInput): Promise<WalletWithBalance> {
    const id = input.id ?? randomUUID();
    await this.pool.query(
      `INSERT INTO wallets (id, user_id, name, currency, initial_balance_minor, icon, color_hex)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        input.user_id,
        input.name,
        input.currency.toUpperCase(),
        input.initial_balance_minor,
        input.icon,
        input.color_hex,
      ]
    );
    const wallets = await this.listWalletsWithBalances(input.user_id);
    return wallets.find((w) => w.id === id)!;
  }

  async updateWallet(
    userId: string,
    walletId: string,
    input: UpdateWalletInput
  ): Promise<WalletWithBalance | null> {
    const res = await this.pool.query(
      `UPDATE wallets
       SET name = COALESCE($3, name),
           icon = COALESCE($4, icon),
           color_hex = COALESCE($5, color_hex),
           is_archived = COALESCE($6, is_archived),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [walletId, userId, input.name ?? null, input.icon ?? null, input.color_hex ?? null, input.is_archived ?? null]
    );
    if (res.rowCount === 0) return null;
    const wallets = await this.listWalletsWithBalances(userId);
    return wallets.find((w) => w.id === walletId) ?? null;
  }

  async listCategories(userId: string): Promise<CategoryRecord[]> {
    const res = await this.pool.query<CategoryRecord>(
      `SELECT id, user_id, name, type::text, icon, color_hex, created_at::text
       FROM categories
       WHERE user_id IS NULL OR user_id = $1
       ORDER BY created_at ASC`,
      [userId]
    );
    return res.rows;
  }

  async createCategory(input: CreateCategoryInput): Promise<CategoryRecord> {
    const id = input.id ?? randomUUID();
    const res = await this.pool.query<CategoryRecord>(
      `INSERT INTO categories (id, user_id, name, type, icon, color_hex)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, user_id, name, type::text, icon, color_hex, created_at::text`,
      [id, input.user_id, input.name, input.type, input.icon, input.color_hex]
    );
    return res.rows[0];
  }

  async listTransactions(filter: ListTransactionsFilter): Promise<TransactionRecord[]> {
    const params: unknown[] = [filter.user_id];
    const clauses = ['user_id = $1', 'deleted_at IS NULL'];
    if (filter.wallet_id) {
      params.push(filter.wallet_id);
      clauses.push(`(wallet_id = $${params.length} OR target_wallet_id = $${params.length})`);
    }
    if (filter.from) {
      params.push(filter.from);
      clauses.push(`occurred_at >= $${params.length}`);
    }
    if (filter.to) {
      params.push(filter.to);
      clauses.push(`occurred_at < $${params.length}`);
    }
    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;
    params.push(limit, offset);

    const res = await this.pool.query<TransactionRecord & { amount_minor: string }>(
      `SELECT id, user_id, wallet_id, target_wallet_id, category_id,
              amount_minor::text, type::text, note, occurred_at::text, deleted_at::text, updated_at::text
       FROM transactions
       WHERE ${clauses.join(' AND ')}
       ORDER BY occurred_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return res.rows.map((r) => ({ ...r, amount_minor: Number(r.amount_minor) }));
  }

  async createTransaction(input: UpsertTransactionInput): Promise<TransactionRecord> {
    const id = input.id ?? randomUUID();
    const res = await this.pool.query<TransactionRecord & { amount_minor: string }>(
      `INSERT INTO transactions (id, user_id, wallet_id, target_wallet_id, category_id, amount_minor, type, note, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, user_id, wallet_id, target_wallet_id, category_id,
                 amount_minor::text, type::text, note, occurred_at::text, deleted_at::text, updated_at::text`,
      [
        id,
        input.user_id,
        input.wallet_id,
        input.target_wallet_id ?? null,
        input.category_id ?? null,
        input.amount_minor,
        input.type,
        input.note ?? null,
        input.occurred_at,
      ]
    );
    const row = res.rows[0];
    return { ...row, amount_minor: Number(row.amount_minor) };
  }

  async updateTransaction(
    userId: string,
    txId: string,
    patch: Partial<UpsertTransactionInput>
  ): Promise<TransactionRecord | null> {
    const res = await this.pool.query<TransactionRecord & { amount_minor: string }>(
      `UPDATE transactions
       SET wallet_id = COALESCE($3, wallet_id),
           target_wallet_id = COALESCE($4, target_wallet_id),
           category_id = COALESCE($5, category_id),
           amount_minor = COALESCE($6, amount_minor),
           type = COALESCE($7, type),
           note = COALESCE($8, note),
           occurred_at = COALESCE($9, occurred_at),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING id, user_id, wallet_id, target_wallet_id, category_id,
                 amount_minor::text, type::text, note, occurred_at::text, deleted_at::text, updated_at::text`,
      [
        txId,
        userId,
        patch.wallet_id ?? null,
        patch.target_wallet_id ?? null,
        patch.category_id ?? null,
        patch.amount_minor ?? null,
        patch.type ?? null,
        patch.note ?? null,
        patch.occurred_at ?? null,
      ]
    );
    if (res.rowCount === 0) return null;
    const row = res.rows[0];
    return { ...row, amount_minor: Number(row.amount_minor) };
  }

  async softDeleteTransaction(userId: string, txId: string): Promise<TransactionRecord | null> {
    const res = await this.pool.query<TransactionRecord & { amount_minor: string }>(
      `UPDATE transactions
       SET deleted_at = COALESCE(deleted_at, NOW()), updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, user_id, wallet_id, target_wallet_id, category_id,
                 amount_minor::text, type::text, note, occurred_at::text, deleted_at::text, updated_at::text`,
      [txId, userId]
    );
    if (res.rowCount === 0) return null;
    const row = res.rows[0];
    return { ...row, amount_minor: Number(row.amount_minor) };
  }

  async listBudgetsWithUsage(userId: string, nowIso = new Date().toISOString()): Promise<BudgetWithUsage[]> {
    const res = await this.pool.query<BudgetRecord & { limit_minor: string }>(
      `SELECT id, user_id, category_id, wallet_id, limit_minor::text, period::text, start_date::text, created_at::text
       FROM budgets
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );
    const out: BudgetWithUsage[] = [];
    for (const row of res.rows) {
      const { startIso, endIso } = getBudgetWindow(row.period, nowIso);
      const spentRes = await this.pool.query<{ spent: string }>(
        `SELECT COALESCE(SUM(amount_minor), 0)::text AS spent
         FROM transactions
         WHERE user_id = $1
           AND deleted_at IS NULL
           AND type = 'expense'
           AND occurred_at >= $2
           AND occurred_at < $3
           AND ($4::uuid IS NULL OR category_id = $4)
           AND ($5::uuid IS NULL OR wallet_id = $5)`,
        [userId, startIso, endIso, row.category_id, row.wallet_id]
      );
      out.push({
        ...row,
        limit_minor: Number(row.limit_minor),
        spent_minor: Number(spentRes.rows[0]?.spent ?? '0'),
      });
    }
    return out;
  }

  async createBudget(input: CreateBudgetInput): Promise<BudgetWithUsage> {
    const id = input.id ?? randomUUID();
    await this.pool.query(
      `INSERT INTO budgets (id, user_id, category_id, wallet_id, limit_minor, period, start_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        input.user_id,
        input.category_id ?? null,
        input.wallet_id ?? null,
        input.limit_minor,
        input.period,
        input.start_date,
      ]
    );
    const list = await this.listBudgetsWithUsage(input.user_id);
    return list.find((b) => b.id === id)!;
  }

  async getAnalyticsSummary(userId: string, month: string): Promise<AnalyticsSummary> {
    const { startIso, endIso } = monthBounds(month);
    const totalsRes = await this.pool.query<{ total_income: string; total_expense: string }>(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount_minor ELSE 0 END), 0)::text AS total_income,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor ELSE 0 END), 0)::text AS total_expense
       FROM transactions
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND type != 'transfer'
         AND occurred_at >= $2
         AND occurred_at < $3`,
      [userId, startIso, endIso]
    );
    const catRes = await this.pool.query<{
      category_id: string | null;
      name: string | null;
      color_hex: string | null;
      icon: string | null;
      total_minor: string;
    }>(
      `SELECT t.category_id,
              c.name,
              c.color_hex,
              c.icon,
              SUM(t.amount_minor)::text AS total_minor
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = $1
         AND t.deleted_at IS NULL
         AND t.type = 'expense'
         AND t.occurred_at >= $2
         AND t.occurred_at < $3
       GROUP BY t.category_id, c.name, c.color_hex, c.icon
       ORDER BY SUM(t.amount_minor) DESC`,
      [userId, startIso, endIso]
    );
    const totalIncome = Number(totalsRes.rows[0]?.total_income ?? '0');
    const totalExpense = Number(totalsRes.rows[0]?.total_expense ?? '0');
    return {
      month,
      total_income_minor: totalIncome,
      total_expense_minor: totalExpense,
      net_flow_minor: totalIncome - totalExpense,
      categories: catRes.rows.map((r) => ({
        category_id: r.category_id,
        name: r.name ?? 'Uncategorized',
        color_hex: r.color_hex ?? '#64748B',
        icon: r.icon ?? 'tag',
        total_minor: Number(r.total_minor),
      })),
    };
  }

  async syncPush(userId: string, payload: SyncPushPayload): Promise<{ synced_at: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const w of payload.wallets ?? []) {
        await client.query(
          `INSERT INTO wallets (id, user_id, name, currency, initial_balance_minor, icon, color_hex, is_archived, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()))
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             currency = EXCLUDED.currency,
             initial_balance_minor = EXCLUDED.initial_balance_minor,
             icon = EXCLUDED.icon,
             color_hex = EXCLUDED.color_hex,
             is_archived = EXCLUDED.is_archived,
             updated_at = EXCLUDED.updated_at
           WHERE wallets.user_id = $2 AND EXCLUDED.updated_at >= wallets.updated_at`,
          [
            w.id ?? randomUUID(),
            userId,
            w.name,
            w.currency.toUpperCase(),
            w.initial_balance_minor,
            w.icon,
            w.color_hex,
            w.is_archived ?? false,
            w.updated_at ?? null,
          ]
        );
      }

      for (const c of payload.categories ?? []) {
        await client.query(
          `INSERT INTO categories (id, user_id, name, type, icon, color_hex)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [c.id ?? randomUUID(), userId, c.name, c.type, c.icon, c.color_hex]
        );
      }

      for (const tx of payload.transactions ?? []) {
        await client.query(
          `INSERT INTO transactions (id, user_id, wallet_id, target_wallet_id, category_id, amount_minor, type, note, occurred_at, deleted_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11::timestamptz, NOW()))
           ON CONFLICT (id) DO UPDATE SET
             wallet_id = EXCLUDED.wallet_id,
             target_wallet_id = EXCLUDED.target_wallet_id,
             category_id = EXCLUDED.category_id,
             amount_minor = EXCLUDED.amount_minor,
             type = EXCLUDED.type,
             note = EXCLUDED.note,
             occurred_at = EXCLUDED.occurred_at,
             deleted_at = EXCLUDED.deleted_at,
             updated_at = EXCLUDED.updated_at
           WHERE transactions.user_id = $2 AND EXCLUDED.updated_at >= transactions.updated_at`,
          [
            tx.id ?? randomUUID(),
            userId,
            tx.wallet_id,
            tx.target_wallet_id ?? null,
            tx.category_id ?? null,
            tx.amount_minor,
            tx.type,
            tx.note ?? null,
            tx.occurred_at,
            tx.deleted_at ?? null,
            tx.updated_at ?? null,
          ]
        );
      }
      await client.query('COMMIT');
      return { synced_at: new Date().toISOString() };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async syncPull(userId: string, sinceIso: string) {
    const walletsRes = await this.pool.query<WalletRecord & { initial_balance_minor: string }>(
      `SELECT id, user_id, name, currency, initial_balance_minor::text, icon, color_hex, is_archived,
              created_at::text, updated_at::text
       FROM wallets WHERE user_id = $1 AND updated_at > $2`,
      [userId, sinceIso]
    );
    const categoriesRes = await this.pool.query<CategoryRecord>(
      `SELECT id, user_id, name, type::text, icon, color_hex, created_at::text
       FROM categories WHERE user_id = $1 AND created_at > $2`,
      [userId, sinceIso]
    );
    const txRes = await this.pool.query<TransactionRecord & { amount_minor: string }>(
      `SELECT id, user_id, wallet_id, target_wallet_id, category_id, amount_minor::text, type::text, note,
              occurred_at::text, deleted_at::text, updated_at::text
       FROM transactions WHERE user_id = $1 AND updated_at > $2`,
      [userId, sinceIso]
    );
    return {
      wallets: walletsRes.rows.map((w) => ({
        ...w,
        initial_balance_minor: Number(w.initial_balance_minor),
      })),
      categories: categoriesRes.rows,
      transactions: txRes.rows.map((t) => ({
        ...t,
        amount_minor: Number(t.amount_minor),
      })),
      synced_at: new Date().toISOString(),
    };
  }
}
