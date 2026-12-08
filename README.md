# Monvo — Offline-First Mobile Expense Tracker (Phase 1 MVP)

Monvo is a Spendee-style personal finance mobile application built with **Expo (React Native + TypeScript)**, **NativeWind**, **Expo SQLite**, and a **Fastify + PostgreSQL** backend API.

## Repository Structure

- `apps/mobile`: Expo React Native TypeScript mobile application
  - `src/utils/money.ts`: Integer minor-unit currency parsing and presentation formatting (zero floating-point arithmetic)
  - `src/db/schema.ts` & `src/db/repository.ts`: Offline-first SQLite schema, compound indexes, dynamic balance calculation (`initial_balance_minor + SUM(...)`), soft deletes, and sync queue
  - `src/screens/`: `AuthScreen`, `OnboardingScreen`, `BiometricLockScreen`, `DashboardScreen`, `AnalyticsScreen`, `BudgetsScreen`, `SettingsScreen`
  - `src/components/`: Bottom-half `QuickAddModal` (one-handed custom keypad + category grid + segmented control), `AddWalletModal`
  - `src/navigation/MainNavigator.tsx`: Bottom Tab Bar with raised center `+` FAB
- `apps/api`: Node.js + Fastify + TypeScript REST API & PostgreSQL schema
  - `db/schema.sql`: Core PostgreSQL DDL (`users`, `wallets`, `categories`, `transactions`, `budgets`, `recurring_rules`)
  - `src/app.ts` & `src/store.ts`: REST endpoints (`/api/v1/auth/*`, `/wallets`, `/categories`, `/transactions`, `/budgets`, `/analytics/summary`, `/sync/push`, `/sync/pull`) with PostgreSQL and local in-memory fallback

## Running Locally

### 1. Backend API
```bash
cd apps/api
npm install
# Optional: set DATABASE_URL=postgres://... (defaults to in-memory store for local dev)
npm run dev
```

### 2. Mobile App (Expo)
```bash
cd apps/mobile
npm install
npx expo start
```

### 3. Verification
```bash
# Mobile unit tests
node --test apps/mobile/test/core.test.ts

# Mobile TypeScript check
cd apps/mobile && npx tsc --noEmit

# Backend API tests & TypeScript check
cd apps/api && npm run typecheck && npm test
```
