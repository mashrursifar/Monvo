import type { CategoryType } from '../types/domain';

export interface CategorySeed {
  name: string;
  type: CategoryType;
  icon: string;
  color_hex: string;
}

export const DEFAULT_CATEGORY_SEEDS: CategorySeed[] = [
  { name: 'Food & Drink', type: 'expense', icon: 'fast-food-outline', color_hex: '#F97316' },
  { name: 'Groceries', type: 'expense', icon: 'cart-outline', color_hex: '#10B981' },
  { name: 'Transport', type: 'expense', icon: 'car-outline', color_hex: '#3B82F6' },
  { name: 'Shopping', type: 'expense', icon: 'bag-handle-outline', color_hex: '#EC4899' },
  { name: 'Housing', type: 'expense', icon: 'home-outline', color_hex: '#8B5CF6' },
  { name: 'Utilities', type: 'expense', icon: 'flash-outline', color_hex: '#EAB308' },
  { name: 'Health', type: 'expense', icon: 'medkit-outline', color_hex: '#EF4444' },
  { name: 'Entertainment', type: 'expense', icon: 'film-outline', color_hex: '#06B6D4' },
  { name: 'Travel', type: 'expense', icon: 'airplane-outline', color_hex: '#14B8A6' },
  { name: 'Other', type: 'expense', icon: 'pricetag-outline', color_hex: '#64748B' },
  { name: 'Salary', type: 'income', icon: 'briefcase-outline', color_hex: '#10B981' },
  { name: 'Freelance', type: 'income', icon: 'laptop-outline', color_hex: '#3B82F6' },
  { name: 'Investments', type: 'income', icon: 'trending-up-outline', color_hex: '#8B5CF6' },
  { name: 'Gifts', type: 'income', icon: 'gift-outline', color_hex: '#EC4899' },
  { name: 'Other Income', type: 'income', icon: 'add-circle-outline', color_hex: '#06B6D4' },
];

export const WALLET_PRESETS = [
  { label: 'Cash', icon: 'cash-outline', color_hex: '#10B981' },
  { label: 'Bank Account', icon: 'business-outline', color_hex: '#3B82F6' },
  { label: 'Credit Card', icon: 'card-outline', color_hex: '#8B5CF6' },
  { label: 'Savings', icon: 'shield-checkmark-outline', color_hex: '#F59E0B' },
];
