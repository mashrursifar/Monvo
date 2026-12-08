import type { Transaction } from '../types/domain';

export interface TransactionDateGroup {
  dateKey: string; // YYYY-MM-DD
  label: string;
  netMinor: number;
  items: Transaction[];
}

export function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateHeading(dateKey: string, now = new Date()): string {
  const todayKey = toLocalDateKey(now.toISOString());
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterdayDate.toISOString());

  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';

  const [year, month, day] = dateKey.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function groupTransactionsByDate(
  transactions: Transaction[],
  now = new Date()
): TransactionDateGroup[] {
  const map = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (tx.deleted_at) continue;
    const key = toLocalDateKey(tx.occurred_at);
    const list = map.get(key);
    if (list) {
      list.push(tx);
    } else {
      map.set(key, [tx]);
    }
  }

  const keys = Array.from(map.keys()).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  return keys.map((dateKey) => {
    const items = map.get(dateKey)!;
    let netMinor = 0;
    for (const tx of items) {
      if (tx.type === 'income') netMinor += tx.amount_minor;
      else if (tx.type === 'expense') netMinor -= tx.amount_minor;
    }
    return {
      dateKey,
      label: formatDateHeading(dateKey, now),
      netMinor,
      items,
    };
  });
}

export function getMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const shifted = new Date(y, m - 1 + delta, 1);
  return getMonthKey(shifted);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}
