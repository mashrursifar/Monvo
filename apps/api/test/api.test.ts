import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { buildApp } from '../src/app.js';
import { MemoryDataStore } from '../src/store.js';

const AUTH_CONFIG = {
  accessSecret: 'test-access-secret',
  refreshSecret: 'test-refresh-secret',
};

test('Auth, wallets, integer minor-unit balances, transfer exclusion, and delta sync', async () => {
  const store = new MemoryDataStore();
  const app = await buildApp({ store, authConfig: AUTH_CONFIG });

  // 1. Register user (provisions default categories)
  const regRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email: 'alex@monvo.app',
      password: 'Password123!',
      default_currency: 'USD',
    },
  });
  assert.equal(regRes.statusCode, 201);
  const regBody = regRes.json();
  assert.ok(regBody.access_token);
  assert.ok(regBody.refresh_token);

  const headers = { authorization: `Bearer ${regBody.access_token}` };

  // 2. Verify default categories were seeded
  const catsRes = await app.inject({
    method: 'GET',
    url: '/api/v1/categories',
    headers,
  });
  assert.equal(catsRes.statusCode, 200);
  const cats = catsRes.json().categories;
  assert.ok(cats.length >= 10);
  const foodCat = cats.find((c: { name: string }) => c.name === 'Food & Drink');
  const salaryCat = cats.find((c: { name: string }) => c.name === 'Salary');
  assert.ok(foodCat);
  assert.ok(salaryCat);

  // 3. Create two wallets (minor units: $1000.00 = 100000, $200.00 = 20000)
  const w1Res = await app.inject({
    method: 'POST',
    url: '/api/v1/wallets',
    headers,
    payload: {
      name: 'Main Bank',
      currency: 'USD',
      initial_balance_minor: 100000,
      icon: 'landmark',
      color_hex: '#10B981',
    },
  });
  assert.equal(w1Res.statusCode, 201);
  const bankWallet = w1Res.json().wallet;

  const w2Res = await app.inject({
    method: 'POST',
    url: '/api/v1/wallets',
    headers,
    payload: {
      name: 'Cash',
      currency: 'USD',
      initial_balance_minor: 20000,
      icon: 'banknote',
      color_hex: '#3B82F6',
    },
  });
  assert.equal(w2Res.statusCode, 201);
  const cashWallet = w2Res.json().wallet;

  // 4. Create income (+50000), expense (-1999), and transfer (bank -> cash 15000)
  const month = '2026-12';
  await app.inject({
    method: 'POST',
    url: '/api/v1/transactions',
    headers,
    payload: {
      wallet_id: bankWallet.id,
      category_id: salaryCat.id,
      amount_minor: 50000,
      type: 'income',
      note: 'December paycheck',
      occurred_at: '2026-12-05T10:00:00.000Z',
    },
  });

  const expRes = await app.inject({
    method: 'POST',
    url: '/api/v1/transactions',
    headers,
    payload: {
      wallet_id: cashWallet.id,
      category_id: foodCat.id,
      amount_minor: 1999,
      type: 'expense',
      note: 'Lunch',
      occurred_at: '2026-12-06T12:30:00.000Z',
    },
  });
  const expenseTx = expRes.json().transaction;

  await app.inject({
    method: 'POST',
    url: '/api/v1/transactions',
    headers,
    payload: {
      wallet_id: bankWallet.id,
      target_wallet_id: cashWallet.id,
      amount_minor: 15000,
      type: 'transfer',
      note: 'ATM withdrawal',
      occurred_at: '2026-12-07T09:00:00.000Z',
    },
  });

  // 5. Verify computed balances:
  // Bank: 100000 + 50000 - 15000 = 135000
  // Cash: 20000 - 1999 + 15000 = 33001
  const walletsRes = await app.inject({ method: 'GET', url: '/api/v1/wallets', headers });
  const wallets = walletsRes.json().wallets;
  assert.equal(wallets.find((w: { id: string }) => w.id === bankWallet.id).balance_minor, 135000);
  assert.equal(wallets.find((w: { id: string }) => w.id === cashWallet.id).balance_minor, 33001);

  // 6. Verify analytics excludes transfer
  const analyticsRes = await app.inject({
    method: 'GET',
    url: `/api/v1/analytics/summary?month=${month}`,
    headers,
  });
  assert.equal(analyticsRes.statusCode, 200);
  const summary = analyticsRes.json();
  assert.equal(summary.total_income_minor, 50000);
  assert.equal(summary.total_expense_minor, 1999);
  assert.equal(summary.net_flow_minor, 48001);
  assert.equal(summary.categories.length, 1);
  assert.equal(summary.categories[0].total_minor, 1999);

  // 7. Soft-delete expense and verify wallet balance recalculates
  const delRes = await app.inject({
    method: 'DELETE',
    url: `/api/v1/transactions/${expenseTx.id}`,
    headers,
  });
  assert.equal(delRes.statusCode, 200);
  assert.ok(delRes.json().transaction.deleted_at);

  const walletsAfterDel = (
    await app.inject({ method: 'GET', url: '/api/v1/wallets', headers })
  ).json().wallets;
  assert.equal(
    walletsAfterDel.find((w: { id: string }) => w.id === cashWallet.id).balance_minor,
    35000
  );

  // 8. Offline sync push & pull
  const offlineTxId = randomUUID();
  const pushRes = await app.inject({
    method: 'POST',
    url: '/api/v1/sync/push',
    headers,
    payload: {
      transactions: [
        {
          id: offlineTxId,
          wallet_id: cashWallet.id,
          category_id: foodCat.id,
          amount_minor: 500,
          type: 'expense',
          note: 'Coffee offline',
          occurred_at: '2026-12-08T08:00:00.000Z',
        },
      ],
    },
  });
  assert.equal(pushRes.statusCode, 200);

  const pullRes = await app.inject({
    method: 'GET',
    url: '/api/v1/sync/pull?since=2020-01-01T00:00:00.000Z',
    headers,
  });
  assert.equal(pullRes.statusCode, 200);
  assert.ok(pullRes.json().transactions.some((t: { id: string }) => t.id === offlineTxId));

  // 9. Refresh token rotation
  const refreshRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    payload: { refresh_token: regBody.refresh_token },
  });
  assert.equal(refreshRes.statusCode, 200);
  assert.ok(refreshRes.json().access_token);

  await app.close();
});
