import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDateHeading, groupTransactionsByDate } from '../src/utils/grouping.ts';
import {
  formatMinorCurrency,
  minorToInputString,
  parseDecimalStringToMinor,
} from '../src/utils/money.ts';

test('parseDecimalStringToMinor converts decimals without float drift', () => {
  // Classic IEEE-754 traps: 19.99 * 100 = 1998.9999999999998, 1.005, 0.1 + 0.2
  assert.equal(parseDecimalStringToMinor('19.99', 'USD'), 1999);
  assert.equal(parseDecimalStringToMinor('150.00', 'BDT'), 15000);
  assert.equal(parseDecimalStringToMinor('0.05', 'USD'), 5);
  assert.equal(parseDecimalStringToMinor('.5', 'USD'), 50);
  assert.equal(parseDecimalStringToMinor('1250', 'JPY'), 1250);
});

test('formatMinorCurrency formats integer minor units accurately', () => {
  assert.equal(formatMinorCurrency(1999, 'USD'), '$19.99');
  assert.equal(formatMinorCurrency(-1999, 'USD'), '-$19.99');
  assert.equal(formatMinorCurrency(1999, 'USD', { signed: true }), '+$19.99');
  assert.equal(formatMinorCurrency(15000, 'BDT'), '৳150.00');
  assert.equal(formatMinorCurrency(1250, 'JPY'), '¥1,250');
});

test('minorToInputString restores clean editable strings', () => {
  assert.equal(minorToInputString(1999, 'USD'), '19.99');
  assert.equal(minorToInputString(1500, 'USD'), '15');
  assert.equal(minorToInputString(1550, 'USD'), '15.5');
});

test('groupTransactionsByDate groups by date descending and excludes transfers from daily net', () => {
  const now = new Date(2026, 11, 8, 12, 0, 0);
  const todayIso = new Date(2026, 11, 8, 9, 30, 0).toISOString();
  const yesterdayIso = new Date(2026, 11, 7, 18, 0, 0).toISOString();

  const groups = groupTransactionsByDate(
    [
      {
        id: '1',
        user_id: 'u1',
        wallet_id: 'w1',
        target_wallet_id: null,
        category_id: 'c1',
        amount_minor: 5000,
        type: 'income',
        note: 'Bonus',
        occurred_at: todayIso,
        deleted_at: null,
        updated_at: todayIso,
        sync_status: 'pending',
      },
      {
        id: '2',
        user_id: 'u1',
        wallet_id: 'w1',
        target_wallet_id: 'w2',
        category_id: null,
        amount_minor: 2000,
        type: 'transfer',
        note: 'ATM',
        occurred_at: todayIso,
        deleted_at: null,
        updated_at: todayIso,
        sync_status: 'pending',
      },
      {
        id: '3',
        user_id: 'u1',
        wallet_id: 'w1',
        target_wallet_id: null,
        category_id: 'c2',
        amount_minor: 1250,
        type: 'expense',
        note: 'Dinner',
        occurred_at: yesterdayIso,
        deleted_at: null,
        updated_at: yesterdayIso,
        sync_status: 'pending',
      },
    ],
    now
  );

  assert.equal(groups.length, 2);
  assert.equal(groups[0].label, 'Today');
  assert.equal(groups[0].netMinor, 5000);
  assert.equal(groups[1].label, 'Yesterday');
  assert.equal(groups[1].netMinor, -1250);
  assert.equal(formatDateHeading('2026-12-08', now), 'Today');
});
