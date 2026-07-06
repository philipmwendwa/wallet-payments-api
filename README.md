# Wallet & Payments API

A small NestJS API for managing customer wallets and transfers, built with TypeORM and SQLite.

## Setup

\`\`\`bash
npm install
npm run start:dev   # starts the API on http://localhost:3000
npm run test        # runs the Jest test suite
\`\`\`

Requires Node.js 20+ (TypeORM v1 minimum requirement).

## Architecture

- **CustomersModule** — customer creation (with wallet, created atomically) and fetch-with-balance.
- **WalletsModule** — deposit endpoint.
- **TransactionsModule** — atomic transfers, fetch-by-id, and paginated wallet transaction history.

Each module follows the standard Nest controller → service → repository pattern. Cross-cutting concerns (validation, error shape) are handled globally in `main.ts` rather than per-module.

## Schema

- **Customer** — `id` (UUID), `name`, `email` (unique), `createdAt`.
- **Wallet** — `id` (UUID), `customerId` (FK, unique — enforces 1:1 with Customer), `balance` (integer, minor units), `createdAt`, `updatedAt`.
- **Transaction** — `id` (UUID), `type` (`DEPOSIT` | `TRANSFER`), `fromWalletId` (nullable — null for deposits), `toWalletId`, `amount`, `createdAt`. Both wallet ID columns are indexed since wallet transaction history is a required, frequently-queried endpoint.

A single `Transaction` table houses both deposits and transfers (distinguished by `type`) rather than two separate tables, since both are conceptually "money movement events" against a wallet, and this keeps the paginated history endpoint a single query rather than a union across tables.

## Database choice

TypeORM (v1) with the `better-sqlite3` driver. TypeORM was chosen over Prisma and Knex mainly for its native NestJS integration (`@nestjs/typeorm`) and explicit `QueryRunner` transaction API, which makes the atomic transfer logic easy to reason about and test. Note: TypeORM v1 dropped support for the older async `sqlite3` driver in favor of the synchronous `better-sqlite3`.

## Money representation

All amounts are stored as **integers in minor units** (cents) — never floats — to avoid floating-point rounding errors in financial calculations.

## Error handling

A global exception filter (`AllExceptionsFilter`) ensures every error response has the same shape:

\`\`\`json
{
  "statusCode": 400,
  "errorCode": "INSUFFICIENT_FUNDS",
  "message": "...",
  "path": "/transfers",
  "timestamp": "..."
}
\`\`\`

- Validation errors → 400 (via global `ValidationPipe`, field-specific messages)
- Not found → 404 with a specific `errorCode` (e.g. `WALLET_NOT_FOUND`)
- Business rule failures → 400 with a specific `errorCode` (e.g. `INSUFFICIENT_FUNDS`)
- Unexpected errors → 500, logged server-side, generic message only client-side (no stack traces/SQL ever leaked)

## Transactions

Both customer creation (customer + wallet) and transfers (debit + credit + record) use TypeORM's `QueryRunner` to guarantee atomicity — all steps commit together or none do. The transfer's insufficient-funds check happens inside the transaction, immediately before the debit, to avoid race conditions between concurrent transfers on the same wallet.

## Trade-offs and assumptions

- `synchronize: true` is used for schema sync (fine for a take-home; would be replaced with proper migrations in production).
- No authentication, per the brief.
- Customer-to-wallet is enforced as strictly 1:1.
- Pagination uses simple `page`/`limit` query params rather than cursor-based pagination.

## What I'd do next given another day

- Add idempotency keys on the transfer endpoint to safely handle client retries.
- Add DB-level row locking (`SELECT ... FOR UPDATE` equivalent) as defense-in-depth alongside the transaction, for high-concurrency scenarios.
- Add e2e tests covering the full HTTP layer, not just the service layer.
- Add rate limiting and basic auth guards, since the brief explicitly scoped those out but a real API would need them.

Sample requests for all endpoints are in [`requests.http`](./requests.http) — works directly with the VS Code REST Client extension, or can be adapted to curl/Postman.