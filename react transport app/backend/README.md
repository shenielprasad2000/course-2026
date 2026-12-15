# AXS Inventory – Backend

REST API for AXS Inventory (AXS Transportation Logistics), built with **Hexagonal Architecture (Ports & Adapters)** on Node.js, TypeScript and Express. It implements every entity of the ERD (`react app erd.md`) with the same names as the ERD tables, JWT login with roles, input validation, consistent errors, and an in-memory persistence adapter that can be swapped for a real database without touching the domain or application layers.

## Quick start

```bash
cd backend
npm install
cp .env.example .env        # optional; sensible development defaults exist
npm run dev                 # http://localhost:3000, restarts on change
```

On first start in development an admin account is created. If `BOOTSTRAP_ADMIN_PASSWORD` is empty a random password is generated and printed **once** in the console (`admin@axs.local` by default). Set `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` to choose your own.

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Start with `tsx watch`                               |
| `npm run build`     | Compile to `dist/`                                   |
| `npm start`         | Run the compiled server (`dist/`)                    |
| `npm run typecheck` | `tsc --noEmit`                                       |
| `npm test`          | Vitest: domain, use cases, adapters, architecture    |

Data is held in memory: **restarting the server resets it** (roles and the bootstrap admin are re-created).

## Configuration

All environment-specific values come from environment variables (see `.env.example`); nothing is hard-coded.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` \| `test` \| `production` |
| `PORT` | HTTP port (default 3000) |
| `JWT_SECRET` | HS256 signing secret; **required (≥ 32 chars) in production** |
| `JWT_EXPIRES_IN_SECONDS` | Token lifetime (default 8 h) |
| `CORS_ORIGINS` | Comma-separated origins, `*` for any |
| `PERSISTENCE_DRIVER` | `memory` (only adapter shipped) |
| `BOOTSTRAP_ADMIN_*` | First administrator (email, password, employee no., full name) |

## Architecture

```
src/
  domain/            Pure TypeScript. Entities (schemas + invariants), value objects,
                     business rules, authorization policy, errors. Imports nothing else.
  application/
    ports/inbound/   Use-case interfaces (what the outside world can ask for)
    ports/outbound/  Repository, UnitOfWork, PasswordHasher, TokenService, Clock
    usecases/        Implementations: generic CRUD service + stock, scan, auth, user, notification use cases
    services/        Alerts, location directory, stock reservations, vehicle usage
  adapters/
    inbound/http/    Express routes, zod DTOs, auth middleware, error mapping
    outbound/        in-memory persistence, scrypt hasher, JWT token service, system clock
  infrastructure/    config (env), composition root (container.ts), server bootstrap
```

Dependencies only point inward: `adapters → application → domain`. `tests/architecture/dependency-rules.test.ts` fails the build if the domain or application layer imports an adapter, `express`, `zod`, `jsonwebtoken`, Node built-ins, etc. The HTTP adapter talks only to inbound ports (`AppUseCases`), never to repositories.

### Swapping the database

Repositories are outbound ports (`application/ports/outbound/repositories.ts`). The whole persistence side is one object, `Persistence { repositories, unitOfWork }`.

1. Implement `Repository<E>` for each table and a `UnitOfWork` (transaction) in a new folder, e.g. `src/adapters/outbound/persistence/postgres/`.
2. Return a `Persistence` from a `createPostgresPersistence(config)` function.
3. Select it in `src/infrastructure/container.ts` (switch on `config.persistenceDriver`) and allow the new value in `config.ts`.

Domain and use cases do not change. `tests/adapters/in-memory-persistence.test.ts` documents the behaviour any repository adapter must provide (unique constraints, FK checks, rollback).

### Extending with a new entity

1. Add a descriptor under `src/domain/entities/` (fields, keys, FKs, unique constraints, mutability) and register it in `entities/index.ts`.
2. Add an `EntityDefinition` in `application/usecases/definitions.ts` if it needs hooks (delete policy, derived fields).
3. Grant roles in `domain/rules/authorization.policy.ts`.
4. Add the table to the in-memory persistence and the REST route is generated automatically.

## Authentication and roles

`POST /api/v1/auth/login` with `{ "email", "password" }` returns `{ data: { token, user } }`; send `Authorization: Bearer <token>` afterwards. Passwords are hashed with scrypt; the hash never leaves the API. Roles (seeded from ERD `ROLES`): `admin`, `supervisor`, `warehouse_staff`, `driver`. Permissions are a matrix in `domain/rules/authorization.policy.ts`, enforced inside the use cases (not only in the HTTP layer):

- **admin** – everything.
- **supervisor** – full CRUD on operational data; read users/roles, stock levels and reservations; create movements and scans.
- **warehouse_staff** – read operational data and reservations; create movements, scans, count lines; update shipments, shipment lines and alerts.
- **driver** – read reference data, stock and reservations, and outbound orders; update only orders (and their lines) assigned to them; create movements and scans.

## API overview

Base path `/api/v1`. Success: `{ "data": ..., "meta": { total, limit, offset } }` (lists). Error: `{ "error": { "code", "message", "details?" } }` with 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict (unique), 422 business rule violation.

Every entity is exposed as `/api/v1/<entity>` with `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, restricted where the ERD says so:

| Resource | Verbs | Notes |
| --- | --- | --- |
| roles, users, warehouses, storage-zones, locations, categories, items, item-barcodes, item-thresholds, suppliers, customers, vehicles, inbound-shipments, inbound-shipment-lines, outbound-orders, outbound-order-lines, stock-counts, stock-count-lines, stock-alerts, notifications | full CRUD | Foreign keys validated; deleting a referenced row is refused (409) or cascades where the ERD owns the children |
| stock-levels | read only | `qty_on_hand` changes only by recording movements, `qty_reserved` only through order reservations |
| stock-reservations | read only | The pick list: stock held for orders that are being picked (see "Stock reservations") |
| stock-movements | create + read | Append-only audit trail; each movement atomically updates stock levels |
| scan-events | create + read | Barcode resolves to an item (`item_barcodes`) or location (`locations.barcode`) |
| user-warehouses | read, create, patch, delete | Composite key `/:userId/:warehouseId` |
| notifications | `GET /notifications/mine`, `POST /notifications/:id/read` | Current user's inbox |
| auth | `POST /auth/login`, `GET /auth/me` | |

List query parameters: `q` (search), `limit`, `offset`, `sort`, `order=asc|desc`, plus any column as an equality filter (e.g. `/items?category_id=3`, `/stock-levels?warehouse_id=1`). `GET /items?q=` also matches barcodes; filtering items by a category includes its sub-categories.

Business rules implemented beyond plain CRUD: movement shape per `movement_type` (RECEIPT needs `to_location`, DISPATCH `from_location`, TRANSFER both and different, ADJUSTMENT needs a reason); insufficient stock → 422 `INSUFFICIENT_STOCK` with full rollback; stock reservations for orders being picked; low-stock alerts from `item_thresholds` (on available stock); discrepancy alerts from stock-count lines; status transitions for shipments, orders, counts and vehicles; warehouse and vehicle status rules; category cycle prevention.

## Stock reservations

`STOCK_LEVELS.qty_reserved` is backed by a rule. This adds one table to the ERD (see "ERD amendments").

- **When:** stock is reserved when an outbound order moves `pending → picking`. It is released when the order leaves picking (`cancelled` or `dispatched`), when an order line shrinks or is removed, and as dispatch movements ship the goods.
- **How much, and from where:** for every order line, `qty_ordered − qty_dispatched` units are taken from the active locations of the order's warehouse, the location with the most available stock first (ties by location code). There is one reservation row per (order, item, location), and `qty_reserved` of a stock level is the sum of its rows. Available stock is `qty_on_hand − qty_reserved`.
- **Short stock blocks the order, all or nothing:** if any line cannot be covered, the status change is refused with 422 `INSUFFICIENT_STOCK` (`Cannot reserve stock for order ORD-1: BRK-001 needs 20 but only 15 is available; …`, every short item listed) and nothing changes.
- **What reserved stock protects:** transfers, adjustments, dispatches without an order and other orders can only use available stock. A DISPATCH movement that names the order first consumes that order's own reservation at that location, so `qty_on_hand` and `qty_reserved` drop together; a dispatch from a different location hands the unused reservation back.
- **While picking:** adding, resizing, re-pointing or removing an order line adjusts the reservations (and can itself fail with `INSUFFICIENT_STOCK`). The warehouse of an order cannot change once picking has started, and orders that are being picked or are on the road cannot be deleted (cancel a picking order first).
- **Pick list:** `GET /api/v1/stock-reservations?order_id=…` returns the reservations joined with order, item and location. Filters: `order_id`, `item_id`, `location_id`, `warehouse_id`, `q` (item SKU or name). Read only: the system maintains the table.
- **Alerts:** low-stock alerts compare `min_qty` with available stock, so a reservation can raise an alert and a release can clear it.

## Warehouse and vehicle statuses

The ERD stores both as free text. The application fixes the vocabulary and validates it on every write.

| Column | Values | Rules |
| --- | --- | --- |
| `warehouses.status` | `active` (default), `inactive` | An inactive warehouse takes no new inbound shipments, outbound orders, stock counts or incoming stock (receipts, adjustments up, transfers from another warehouse); stock can still leave it or move around inside it. Deactivating is refused (422) while shipments are `expected` or `receiving`, orders are `pending` or `picking`, or counts are `open` or `in_progress`; the message counts them. |
| `vehicles.status` | `available` (default), `in_use`, `maintenance`, `out_of_service` | `in_use` belongs to the system: a vehicle becomes `in_use` when an order assigned to it is dispatched and goes back to `available` when its last dispatched order is delivered (reassigning a dispatched order moves the mark). Clients can neither set nor clear `in_use`. Allowed moves: available → maintenance or out of service, maintenance → available or out of service, out of service → available or maintenance. A vehicle in maintenance or out of service cannot be assigned to an order or used to dispatch one. |

The "system values" mechanism is generic: a field spec can declare `systemValues`, and the schema layer then rejects any client request that sets or clears such a value.

## ERD amendments

Everything else follows the ERD. These two fixes changed it, so the ERD note needs the same changes:

1. New table `STOCK_RESERVATIONS`: `reservation_id` (PK), `order_id` (FK → OUTBOUND_ORDERS, cascade), `item_id` (FK → ITEMS), `location_id` (FK → LOCATIONS), `quantity` (decimal, > 0), `created_at`; unique on (`order_id`, `item_id`, `location_id`).
2. Value lists for `WAREHOUSES.status` and `VEHICLES.status` (above).

**When you add a database adapter:** the in-memory adapter has no legacy data, but a real database may already hold free-text statuses. Normalise them to the lists above before adding the enum or CHECK constraint, and give `STOCK_RESERVATIONS` an index on `order_id` and a unique key on (`order_id`, `item_id`, `location_id`). The reservation rows and the `qty_reserved` update must stay in one transaction; they do, because every use case runs inside the `UnitOfWork`.

## Assumptions and known gaps

- A few natural unique constraints (SKU, barcodes, codes, plate number, email, employee number) were added.
- Reservations are all or nothing: there is no partial picking and no back-order. Stock is only held while an order is being picked, not while it is pending.
- An adjustment or write-off cannot take stock below what is reserved; cancel or finish the order first.
- Not implemented (ERD does not require them): login rate limiting, push notifications, refresh tokens.
