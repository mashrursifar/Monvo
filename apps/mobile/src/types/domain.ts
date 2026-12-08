export type SyncStatus = 'pending' | 'synced';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type BudgetPeriod = 'weekly' | 'monthly' | 'yearly';

export interface UserProfile {
  id: string;
  email: string;
  default_currency: string;
  auth_provider: 'email' | 'google' | 'apple' | 'local';
  biometrics_enabled: boolean;
  onboarding_completed: boolean;
  created_at: string;
}

export interface Wallet {
  id: string;
  user_id: string;
  name: string;
  currency: string;
  initial_balance_minor: number;
  balance_minor: number;
  icon: string;
  color_hex: string;
  is_archived: boolean;
  sync_status: SyncStatus;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  type: CategoryType;
  icon: string;
  color_hex: string;
  sync_status: SyncStatus;
  created_at: string;
}

export interface Transaction {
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
  sync_status: SyncStatus;
  // Joined display fields
  category_name?: string | null;
  category_icon?: string | null;
  category_color?: string | null;
  wallet_name?: string | null;
  wallet_currency?: string | null;
  target_wallet_name?: string | null;
}

export interface BudgetWithUsage {
  id: string;
  user_id: string;
  category_id: string | null;
  category_name?: string | null;
  category_color?: string | null;
  wallet_id: string | null;
  limit_minor: number;
  spent_minor: number;
  period: BudgetPeriod;
  start_date: string;
}

export interface MonthlyBreakdown {
  month: string; // YYYY-MM
  total_income_minor: number;
  total_expense_minor: number;
  net_flow_minor: number;
  categories: Array<{
    category_id: string | null;
    name: string;
    color_hex: string;
    icon: string;
    total_minor: number;
    percentage: number;
  }>;
  daily_series: Array<{
    label: string;
    income_minor: number;
    expense_minor: number;
  }>;
}
