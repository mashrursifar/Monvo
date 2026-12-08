export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type BudgetPeriod = 'weekly' | 'monthly' | 'yearly';

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  oauth_provider: string | null;
  oauth_subject: string | null;
  default_currency: string;
  created_at: string;
  updated_at: string;
}

export interface WalletRecord {
  id: string;
  user_id: string;
  name: string;
  currency: string;
  initial_balance_minor: number;
  icon: string;
  color_hex: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface WalletWithBalance extends WalletRecord {
  balance_minor: number;
}

export interface CategoryRecord {
  id: string;
  user_id: string | null;
  name: string;
  type: CategoryType;
  icon: string;
  color_hex: string;
  created_at: string;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  wallet_id: string;
  target_wallet_id: string | null;
  category_id: string | null;
  amount_minor: number;
  type: TransactionType;
  note: string | null;
  occurred_at: string;
  deleted_at: string | null;
  updated_at: string;
}

export interface BudgetRecord {
  id: string;
  user_id: string;
  category_id: string | null;
  wallet_id: string | null;
  limit_minor: number;
  period: BudgetPeriod;
  start_date: string;
  created_at: string;
}
