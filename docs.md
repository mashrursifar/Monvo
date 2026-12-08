# **Monvo — Mobile Expense Tracker Build Guide**

Comprehensive technical architectural blueprint and implementation specification for building an offline-first, high-performance personal finance application.

# **1\. Product Overview & Core UX Principles**

Monvo is a Spendee-style personal finance and expense tracking mobile application designed for speed, visual clarity, and data precision. App performance and user retention depend on three foundational principles:

* **Frictionless Entry:** Users must be able to log an expense in under 5 seconds with one hand. All primary entry controls are anchored to the bottom third of the viewport.  
* **Offline-First Reliability:** Transactions must save locally immediately without blocking for network roundtrips, followed by resilient background synchronization when connectivity is available.  
* **Instant Visual Feedback:** Immediate recalculation of net balances, category spending shares, and budget thresholds upon data capture to provide clear insight into financial health at a glance.

# **2\. Recommended Tech Stack**

| Layer | Recommended Technology | Rationale |
| :---- | :---- | :---- |
| Mobile Framework | React Native (Expo) \+ TypeScript | Single cross-platform codebase for iOS and Android, fast iteration with EAS, native bridge for camera, biometric sensors, and push notifications. |
| Local Storage (Offline-First) | Expo SQLite or WatermelonDB | High-throughput local storage engine capable of running relational queries, supporting sub-millisecond writes, and tracking synchronization deltas. |
| Backend API | Node.js (Express/Fastify) or Python (FastAPI) | Lightweight asynchronous REST API layer for JWT authentication, sync conflict resolution, aggregated reporting, and recurring job processing. |
| Primary Database | PostgreSQL (Self-Hosted or Supabase) | Enterprise-grade relational integrity, foreign key constraints, and robust ACID transaction guarantees to eliminate multi-wallet balance anomalies. |
| Styling & Charts | NativeWind \+ react-native-gifted-charts | Maintainable utility-first styles combined with high-performance SVG/canvas rendering for real-time donut charts, bar trends, and cash-flow curves. |
| Authentication & Security | JWT (Access \+ Refresh), Expo SecureStore, Biometrics | Encrypted on-device credential storage, seamless background token refresh cycles, and hardware-backed biometric authentication (FaceID/Fingerprint). |

# **3\. Core Database Schema (PostgreSQL)**

All monetary amounts must be stored as `BIGINT` integers in minor currency units (e.g., `1999` for \$19.99 or `15000` for 150.00 BDT) to eliminate floating-point rounding errors across computations.

* **users**  
  * `id`: UUID (Primary Key)  
  * `email`: VARCHAR(255) (Unique, Not Null)  
  * `password_hash`: TEXT (Not Null)  
  * `default_currency`: CHAR(3) (Default: 'USD')  
  * `created_at`: TIMESTAMPTZ (Default: NOW())  
  * `updated_at`: TIMESTAMPTZ (Default: NOW())  
* **wallets**  
  * `id`: UUID (Primary Key)  
  * `user_id`: UUID (Foreign Key \-\> users.id, Index)  
  * `name`: VARCHAR(64) (e.g., Cash, Bank Account, Credit Card)  
  * `currency`: CHAR(3) (Not Null)  
  * `initial_balance_minor`: BIGINT (Default: 0\)  
  * `icon`: VARCHAR(64)  
  * `color_hex`: CHAR(7)  
  * `is_archived`: BOOLEAN (Default: FALSE)  
  * `created_at`: TIMESTAMPTZ (Default: NOW())  
  * `updated_at`: TIMESTAMPTZ (Default: NOW())  
* **categories**  
  * `id`: UUID (Primary Key)  
  * `user_id`: UUID (Foreign Key \-\> users.id, Nullable for default system categories)  
  * `name`: VARCHAR(64) (Not Null)  
  * `type`: ENUM ('income', 'expense')  
  * `icon`: VARCHAR(64)  
  * `color_hex`: CHAR(7)  
  * `created_at`: TIMESTAMPTZ (Default: NOW())  
* **transactions**  
  * `id`: UUID (Primary Key)  
  * `user_id`: UUID (Foreign Key \-\> users.id, Index)  
  * `wallet_id`: UUID (Foreign Key \-\> wallets.id, Index)  
  * `target_wallet_id`: UUID (Foreign Key \-\> wallets.id, Nullable, populated for transfers)  
  * `category_id`: UUID (Foreign Key \-\> categories.id, Nullable, Index)  
  * `amount_minor`: BIGINT (Not Null)  
  * `type`: ENUM ('income', 'expense', 'transfer')  
  * `note`: TEXT  
  * `occurred_at`: TIMESTAMPTZ (Not Null, Index)  
  * `deleted_at`: TIMESTAMPTZ (Nullable, for soft-delete synchronization)  
  * `updated_at`: TIMESTAMPTZ (Not Null, Index)  
* **budgets**  
  * `id`: UUID (Primary Key)  
  * `user_id`: UUID (Foreign Key \-\> users.id, Index)  
  * `category_id`: UUID (Foreign Key \-\> categories.id, Nullable)  
  * `wallet_id`: UUID (Foreign Key \-\> wallets.id, Nullable)  
  * `limit_minor`: BIGINT (Not Null)  
  * `period`: ENUM ('weekly', 'monthly', 'yearly')  
  * `start_date`: DATE (Not Null)  
  * `created_at`: TIMESTAMPTZ (Default: NOW())  
* **recurring\_rules**  
  * `id`: UUID (Primary Key)  
  * `user_id`: UUID (Foreign Key \-\> users.id, Index)  
  * `wallet_id`: UUID (Foreign Key \-\> wallets.id)  
  * `category_id`: UUID (Foreign Key \-\> categories.id)  
  * `amount_minor`: BIGINT (Not Null)  
  * `type`: ENUM ('income', 'expense')  
  * `frequency`: ENUM ('daily', 'weekly', 'monthly', 'yearly')  
  * `next_run_at`: TIMESTAMPTZ (Not Null, Index)  
  * `is_active`: BOOLEAN (Default: TRUE)

# **4\. Core REST API Endpoints**

| Module | Endpoint | Description |
| :---- | :---- | :---- |
| Auth | POST /api/v1/auth/register | Register a new user account and provision default categories. |
| Auth | POST /api/v1/auth/login | Authenticate via email/password and issue JWT tokens. |
| Auth | POST /api/v1/auth/refresh | Issue a new access token using a valid refresh token. |
| Wallets | GET /api/v1/wallets | Fetch all wallets for the authenticated user with computed balances. |
| Wallets | POST /api/v1/wallets | Create a new user wallet with target currency and opening balance. |
| Wallets | PATCH /api/v1/wallets/:id | Update wallet metadata (name, color, icon, archive status). |
| Categories | GET /api/v1/categories | Retrieve user-defined and system default expense/income categories. |
| Categories | POST /api/v1/categories | Create a custom category bound to the user profile. |
| Transactions | GET /api/v1/transactions | List transactions with support for pagination, wallet, and date filters. |
| Transactions | POST /api/v1/transactions | Record a new expense, income, or transfer transaction. |
| Transactions | PATCH /api/v1/transactions/:id | Mutate transaction properties with update timestamp recalculation. |
| Transactions | DELETE /api/v1/transactions/:id | Mark transaction as soft-deleted for delta sync propagation. |
| Budgets | GET /api/v1/budgets | List active budgets alongside computed current-period spending. |
| Budgets | POST /api/v1/budgets | Define a spending ceiling for a specific category or wallet. |
| Analytics | GET /api/v1/analytics/summary | Aggregated monthly totals, category shares, and spending distributions. |
| Sync | POST /api/v1/sync/push | Push local offline transactions, updates, and soft-deletes to server. |
| Sync | GET /api/v1/sync/pull?since=:ts | Pull all remote changes modified after the specified timestamp. |

# **5\. Mobile App Navigation & Screen Architecture**

The application adopts a persistent Bottom Tab Bar with a prominent, raised center Floating Action Button (FAB) styled for natural thumb reach on single-handed interactions.

* **1\. Dashboard (Home Screen):** Displays aggregate net worth across all active wallets, a horizontal wallet balance carousel, and an infinite-scrolling transaction feed grouped by date with swipe actions for quick editing or deletion.  
* **2\. Budgets Screen:** Overview of weekly and monthly spending limits. Displays dynamic progress bars color-coded by expenditure status: Green (\< 80%), Amber (80%–99%), and Red (≥ 100%).  
* **3\. Center "+" Action (Quick-Add Modal):** A non-intrusive sheet containing a native-like custom numeric keypad, segmented control for transaction type (Expense / Income / Transfer), an icon grid for categories, wallet selectors, a date chip, and an expandable memo field.  
* **4\. Analytics Screen:** Visual reporting dashboard featuring dynamic time-window filtering (Week / Month / Year), dual-series cash-flow bar charts, and a category breakdown donut chart with contextual legend labels.  
* **5\. Profile & Settings:** Configuration panel for default currencies, recurring transaction automation, CSV/PDF export generation, biometric unlock switches, and cloud sync operational status.

# **6\. Phased Build Roadmap**

## **Phase 1: Core MVP (Weeks 1–2)**

* Initialize the repository with Expo, TypeScript, Tailwind CSS (NativeWind), and local SQLite persistence.  
* Implement user authentication (Email/Password and OAuth) paired with an onboarding flow to define the base wallet and currency.  
* Build the primary bottom-half Quick-Add modal with an integrated keypad and responsive category selection grid.  
* Construct the Home Dashboard with date-grouped entries, dynamic wallet balance calculation, and basic swipe interactions.  
* Deliver simple monthly breakdown reporting (net flow totals and category donut chart).

## **Phase 2: Spendee-Level Polish (Weeks 3–4)**

* Develop the full Budgets engine with proactive push alerts when approaching 80% and 100% threshold limits.  
* Implement wallet-to-wallet transfer handling with exclusion mechanics to keep reporting metrics clean.  
* Deploy the recurring schedule processor via scheduled cloud jobs to automate subscriptions, wages, and fixed overheads.  
* Add multi-currency normalization and robust reporting exports (PDF statement sheets and raw CSV formats).  
* Finalize the bi-directional delta synchronization engine with schema validation and timestamp comparison.

## **Phase 3: Smart Differentiators (Weeks 5+)**

* Integrate client-side Receipt Scanning via OCR to parse vendor, transaction date, and total amount directly into the Quick-Add modal.  
* Implement on-device AI categorization heuristics and spending anomaly alerts based on previous spending patterns.  
* Introduce Shared Wallets with multi-tenant permissions for shared budgets, couples, and travel groups.

# **7\. Offline-First Sync Strategy**

* **Local-First Writes:** All record mutations (insert, update, delete) execute synchronously on local SQLite first, flagging the record with `sync_status = 'pending'` and a client-minted UUID. The UI updates instantly without awaiting network responses.  
* **Background Sync Queue:** A background network listener monitors connectivity state. When connected, the sync manager batches pending local items to `POST /api/v1/sync/push`. Upon server acknowledgement, local flags switch to `'synced'`. The client then fetches incoming remote modifications via `GET /api/v1/sync/pull?since=last_synced_at`.  
* **Conflict Resolution:** Conflicts evaluate through a Last-Write-Wins (LWW) policy governed by server-validated `updated_at` timestamps. Records are never deleted immediately from physical storage; soft-deletions (`deleted_at` timestamp set) propagate across devices before records are purged during routine compaction.

# **8\. Key Engineering Gotchas to Avoid**

* **Never use floating-point numbers for money:** Never store, calculate, or manipulate currency using standard floating-point datatypes (`FLOAT`, `DOUBLE`, or native JavaScript `Number`). Always store minor integer units (`BIGINT` or integer cents) and format decimal representations exclusively inside presentation components.  
* **Compute balances safely:** Avoid blindly incrementing or decrementing a single cached balance column on transaction edits. Recompute current balances via `initial_balance_minor + SUM(transactions)` backed by compound indexes on `(wallet_id, occurred_at)`, or execute atomic balance updates strictly within transactional DB boundaries.  
* **Exclude transfers from spending totals:** Transfers between internal accounts (e.g., from Checking to Cash) redistribute liquidity rather than generate real expenditure. Ensure all analytics and budget aggregations enforce `WHERE type != 'transfer'` to prevent artificial spend inflation.  
* **Prioritize one-handed ergonomics:** The numeric entry keypad, category selectors, and primary save buttons must remain within the natural lower sweep of the user's thumb to preserve the sub-5-second capture target. Avoid placing required input triggers at the top of the viewport.

