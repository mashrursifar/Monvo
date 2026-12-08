import type { CategoryType } from './types.js';

export interface DefaultCategorySeed {
  name: string;
  type: CategoryType;
  icon: string;
  color_hex: string;
}

export const DEFAULT_CATEGORIES: DefaultCategorySeed[] = [
  { name: 'Food & Drink', type: 'expense', icon: 'utensils', color_hex: '#F97316' },
  { name: 'Groceries', type: 'expense', icon: 'shopping-cart', color_hex: '#10B981' },
  { name: 'Transport', type: 'expense', icon: 'car', color_hex: '#3B82F6' },
  { name: 'Shopping', type: 'expense', icon: 'shopping-bag', color_hex: '#EC4899' },
  { name: 'Housing', type: 'expense', icon: 'home', color_hex: '#8B5CF6' },
  { name: 'Utilities', type: 'expense', icon: 'zap', color_hex: '#EAB308' },
  { name: 'Health', type: 'expense', icon: 'heart-pulse', color_hex: '#EF4444' },
  { name: 'Entertainment', type: 'expense', icon: 'film', color_hex: '#06B6D4' },
  { name: 'Travel', type: 'expense', icon: 'plane', color_hex: '#14B8A6' },
  { name: 'Other', type: 'expense', icon: 'tag', color_hex: '#64748B' },
  { name: 'Salary', type: 'income', icon: 'briefcase', color_hex: '#10B981' },
  { name: 'Freelance', type: 'income', icon: 'laptop', color_hex: '#3B82F6' },
  { name: 'Investments', type: 'income', icon: 'trending-up', color_hex: '#8B5CF6' },
  { name: 'Gifts', type: 'income', icon: 'gift', color_hex: '#EC4899' },
  { name: 'Other Income', type: 'income', icon: 'plus-circle', color_hex: '#06B6D4' },
];
