import cors from '@fastify/cors';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  type AuthConfig,
  hashPassword,
  issueTokenPair,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from './auth.js';
import type { DataStore } from './store.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: { id: string; email: string };
  }
}

const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  default_currency: z.string().length(3).default('USD'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const oauthSchema = z.object({
  provider: z.enum(['google', 'apple']),
  id_token: z.string().min(4),
  email: z.string().email(),
  default_currency: z.string().length(3).default('USD'),
});

const refreshSchema = z.object({
  refresh_token: z.string().min(1),
});

const createWalletSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(64),
  currency: z.string().length(3),
  initial_balance_minor: z.number().int().default(0),
  icon: z.string().min(1).max(64).default('wallet'),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#10B981'),
});

const patchWalletSchema = z.object({
  name: z.string().min(1).max(64).optional(),
  icon: z.string().min(1).max(64).optional(),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  is_archived: z.boolean().optional(),
});

const createCategorySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(64),
  type: z.enum(['income', 'expense']),
  icon: z.string().min(1).max(64).default('tag'),
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#64748B'),
});

const createTransactionSchema = z.object({
  id: z.string().uuid().optional(),
  wallet_id: z.string().uuid(),
  target_wallet_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  amount_minor: z.number().int().positive(),
  type: z.enum(['income', 'expense', 'transfer']),
  note: z.string().max(1000).nullable().optional(),
  occurred_at: z.string().datetime(),
});

const patchTransactionSchema = z.object({
  wallet_id: z.string().uuid().optional(),
  target_wallet_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  amount_minor: z.number().int().positive().optional(),
  type: z.enum(['income', 'expense', 'transfer']).optional(),
  note: z.string().max(1000).nullable().optional(),
  occurred_at: z.string().datetime().optional(),
});

const createBudgetSchema = z.object({
  id: z.string().uuid().optional(),
  category_id: z.string().uuid().nullable().optional(),
  wallet_id: z.string().uuid().nullable().optional(),
  limit_minor: z.number().int().positive(),
  period: z.enum(['weekly', 'monthly', 'yearly']),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const syncPushSchema = z.object({
  wallets: z
    .array(
      createWalletSchema.extend({
        is_archived: z.boolean().optional(),
        updated_at: z.string().datetime().optional(),
      })
    )
    .optional(),
  categories: z.array(createCategorySchema).optional(),
  transactions: z
    .array(
      createTransactionSchema.extend({
        deleted_at: z.string().datetime().nullable().optional(),
        updated_at: z.string().datetime().optional(),
      })
    )
    .optional(),
});

export interface BuildAppOptions {
  store: DataStore;
  authConfig: AuthConfig;
}

export async function buildApp({ store, authConfig }: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });

  async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
    const header = request.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return reply.status(401).send({ error: 'Missing bearer token' });
    }
    const token = header.slice('Bearer '.length).trim();
    try {
      const payload = verifyAccessToken(token, authConfig);
      request.authUser = { id: payload.sub, email: payload.email };
    } catch {
      return reply.status(401).send({ error: 'Invalid or expired access token' });
    }
  }

  app.get('/health', async () => ({ status: 'ok', service: 'monvo-api' }));

  app.post('/api/v1/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const existing = await store.findUserByEmail(parsed.data.email);
    if (existing) {
      return reply.status(409).send({ error: 'Email already registered' });
    }
    const password_hash = await hashPassword(parsed.data.password);
    const user = await store.createUserWithDefaultCategories({
      email: parsed.data.email,
      password_hash,
      default_currency: parsed.data.default_currency,
    });
    const tokens = issueTokenPair({ id: user.id, email: user.email }, authConfig);
    return reply.status(201).send({
      user: { id: user.id, email: user.email, default_currency: user.default_currency },
      ...tokens,
    });
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const user = await store.findUserByEmail(parsed.data.email);
    if (!user) {
      return reply.status(401).send({ error: 'Invalid credentials' });
    }
    const valid = await verifyPassword(parsed.data.password, user.password_hash);
    if (!valid) {
      return reply.status(401).send({ error: 'Invalid credentials' });
    }
    const tokens = issueTokenPair({ id: user.id, email: user.email }, authConfig);
    return reply.send({
      user: { id: user.id, email: user.email, default_currency: user.default_currency },
      ...tokens,
    });
  });

  app.post('/api/v1/auth/oauth', async (request, reply) => {
    const parsed = oauthSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    let user = await store.findUserByEmail(parsed.data.email);
    if (!user) {
      const randomSecretHash = await hashPassword(parsed.data.id_token + ':' + Date.now());
      user = await store.createUserWithDefaultCategories({
        email: parsed.data.email,
        password_hash: randomSecretHash,
        default_currency: parsed.data.default_currency,
        oauth_provider: parsed.data.provider,
        oauth_subject: parsed.data.id_token.slice(0, 64),
      });
    }
    const tokens = issueTokenPair({ id: user.id, email: user.email }, authConfig);
    return reply.send({
      user: { id: user.id, email: user.email, default_currency: user.default_currency },
      ...tokens,
    });
  });

  app.post('/api/v1/auth/refresh', async (request, reply) => {
    const parsed = refreshSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed' });
    }
    try {
      const payload = verifyRefreshToken(parsed.data.refresh_token, authConfig);
      const user = await store.findUserById(payload.sub);
      if (!user) {
        return reply.status(401).send({ error: 'User no longer exists' });
      }
      const tokens = issueTokenPair({ id: user.id, email: user.email }, authConfig);
      return reply.send(tokens);
    } catch {
      return reply.status(401).send({ error: 'Invalid or expired refresh token' });
    }
  });

  app.get('/api/v1/wallets', { preHandler: requireAuth }, async (request) => {
    const wallets = await store.listWalletsWithBalances(request.authUser!.id);
    return { wallets };
  });

  app.post('/api/v1/wallets', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createWalletSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const wallet = await store.createWallet({ ...parsed.data, user_id: request.authUser!.id });
    return reply.status(201).send({ wallet });
  });

  app.patch('/api/v1/wallets/:id', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = patchWalletSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const { id } = request.params as { id: string };
    const wallet = await store.updateWallet(request.authUser!.id, id, parsed.data);
    if (!wallet) return reply.status(404).send({ error: 'Wallet not found' });
    return reply.send({ wallet });
  });

  app.get('/api/v1/categories', { preHandler: requireAuth }, async (request) => {
    const categories = await store.listCategories(request.authUser!.id);
    return { categories };
  });

  app.post('/api/v1/categories', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createCategorySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const category = await store.createCategory({ ...parsed.data, user_id: request.authUser!.id });
    return reply.status(201).send({ category });
  });

  app.get('/api/v1/transactions', { preHandler: requireAuth }, async (request) => {
    const q = request.query as {
      wallet_id?: string;
      from?: string;
      to?: string;
      limit?: string;
      offset?: string;
    };
    const transactions = await store.listTransactions({
      user_id: request.authUser!.id,
      wallet_id: q.wallet_id,
      from: q.from,
      to: q.to,
      limit: q.limit ? Number(q.limit) : undefined,
      offset: q.offset ? Number(q.offset) : undefined,
    });
    return { transactions };
  });

  app.post('/api/v1/transactions', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createTransactionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    if (parsed.data.type === 'transfer' && !parsed.data.target_wallet_id) {
      return reply.status(400).send({ error: 'target_wallet_id is required for transfers' });
    }
    const transaction = await store.createTransaction({
      ...parsed.data,
      user_id: request.authUser!.id,
    });
    return reply.status(201).send({ transaction });
  });

  app.patch('/api/v1/transactions/:id', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = patchTransactionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const { id } = request.params as { id: string };
    const transaction = await store.updateTransaction(request.authUser!.id, id, parsed.data);
    if (!transaction) return reply.status(404).send({ error: 'Transaction not found' });
    return reply.send({ transaction });
  });

  app.delete('/api/v1/transactions/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const transaction = await store.softDeleteTransaction(request.authUser!.id, id);
    if (!transaction) return reply.status(404).send({ error: 'Transaction not found' });
    return reply.send({ transaction });
  });

  app.get('/api/v1/budgets', { preHandler: requireAuth }, async (request) => {
    const budgets = await store.listBudgetsWithUsage(request.authUser!.id);
    return { budgets };
  });

  app.post('/api/v1/budgets', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createBudgetSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const budget = await store.createBudget({ ...parsed.data, user_id: request.authUser!.id });
    return reply.status(201).send({ budget });
  });

  app.get('/api/v1/analytics/summary', { preHandler: requireAuth }, async (request, reply) => {
    const q = request.query as { month?: string };
    const now = new Date();
    const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const month = q.month ?? defaultMonth;
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return reply.status(400).send({ error: 'month must be YYYY-MM' });
    }
    const summary = await store.getAnalyticsSummary(request.authUser!.id, month);
    return summary;
  });

  app.post('/api/v1/sync/push', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = syncPushSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const result = await store.syncPush(request.authUser!.id, {
      wallets: parsed.data.wallets?.map((w) => ({ ...w, user_id: request.authUser!.id })),
      categories: parsed.data.categories?.map((c) => ({ ...c, user_id: request.authUser!.id })),
      transactions: parsed.data.transactions?.map((t) => ({ ...t, user_id: request.authUser!.id })),
    });
    return reply.send(result);
  });

  app.get('/api/v1/sync/pull', { preHandler: requireAuth }, async (request) => {
    const q = request.query as { since?: string };
    const sinceIso = q.since ?? '1970-01-01T00:00:00.000Z';
    return store.syncPull(request.authUser!.id, sinceIso);
  });

  return app;
}
