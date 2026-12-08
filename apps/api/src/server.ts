import { Pool } from 'pg';
import { buildApp } from './app.js';
import { MemoryDataStore, PostgresDataStore } from './store.js';

const PORT = Number(process.env.PORT ?? 4000);
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'monvo-dev-access-secret';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'monvo-dev-refresh-secret';

async function main() {
  let store;
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    store = new PostgresDataStore(pool);
    console.log('Connected to PostgreSQL data store');
  } else {
    store = new MemoryDataStore();
    console.log('DATABASE_URL not set; using in-memory data store for local development');
  }

  const app = await buildApp({
    store,
    authConfig: {
      accessSecret: ACCESS_SECRET,
      refreshSecret: REFRESH_SECRET,
    },
  });

  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`Monvo API listening on http://localhost:${PORT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
