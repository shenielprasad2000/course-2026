# AXS Inventory – Mobile app (React Native / Expo)

Mobile companion for AXS Transportation Logistics: scan barcodes and QR codes, see stock levels, record movements, work through alerts, and manage every ERD table you have the role for. Built with **Expo (React Native) + TypeScript** using **Hexagonal Architecture (Ports & Adapters)**, and talks to the REST API in `../backend`.

## Quick start

```bash
# 1. Start the API (see ../backend/README.md)
cd ../backend && npm install && npm run dev      # http://localhost:3000

# 2. Start the app
cd ../frontend
npm install
cp .env.example .env                              # set EXPO_PUBLIC_API_URL for your device (see below)
npx expo start                                    # press a / i, or scan the QR code with Expo Go
```

| Command             | What it does                                                       |
| ------------------- | ------------------------------------------------------------------ |
| `npm start`         | Start the Expo dev server                                          |
| `npm run android`   | Start and open on an Android emulator / device                     |
| `npm run ios`       | Start and open on an iOS simulator (macOS)                         |
| `npm run typecheck` | `tsc --noEmit`                                                     |
| `npm test`          | Vitest: domain, use cases (every entity), REST adapter, UI wording, architecture |

### Pointing the app at the API

`EXPO_PUBLIC_API_URL` is the API base URL **including `/api/v1`**; there is no hard-coded address. Expo inlines it at build time, so restart `expo start` (with `-c`) after changing `.env`.

| Where the app runs | Value |
| --- | --- |
| iOS simulator, web | `http://localhost:3000/api/v1` |
| Android emulator | `http://10.0.2.2:3000/api/v1` |
| Physical phone on the same Wi-Fi | `http://<your computer's LAN IP>:3000/api/v1` |

The backend starts with in-memory data and prints a one-time admin password in development (or use `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`). Sign in with that account, create warehouses, zones, locations, categories and items from **More**, then use **Scan**, **Stock** and **Alerts**.

Camera scanning needs a device or emulator with a camera; every scan screen also has a manual code field, so it works on simulators too.

## Screens

- **Login** – JWT sign-in; the session is kept in the platform keychain (`expo-secure-store`) and re-checked at start-up.
- **Home** – open alerts, unread notifications, quick actions, latest alerts.
- **Scan** – camera or manual entry; choose the action (lookup, receive, dispatch, transfer, count). The code is logged in `SCAN_EVENTS`, resolved via `ITEM_BARCODES` / `LOCATIONS.barcode`, and shows stock; one tap continues into a pre-filled movement.
- **Stock** – real-time stock levels (on hand, reserved, available) with search and warehouse filter; tap a row to move stock from there.
- **Alerts** – stock alerts (acknowledge / resolve) and your notifications.
- **More** – account / sign out and every ERD table you may read, with list → detail → create / edit / delete and "Related" links that follow the ERD relationships. An outbound order links to its **stock reservations**, which is the pick list: how much of each item to take from which location.
- **Record movement** – RECEIPT / DISPATCH / TRANSFER / ADJUSTMENT with the same rules the server enforces.

What a role sees is decided by `domain/rules/permissions.ts` (a mirror of the server's matrix); the API remains the authority and answers 403 for anything else.

## Look and feel (iOS 26)

The UI follows the iOS 26 mockup (`Claude outputs/axs-inventory-ios26.html`): large titles on the five tabs, a floating Liquid Glass tab bar with the open-alert count, inset grouped lists, glass bar buttons, form sheets with a close button and a round checkmark to save, an iOS-style alert dialog and a short "Saved" HUD. It follows the phone's light / dark setting.

- `ui/theme.ts`: iOS system colours for tiles, stripes and glass; darker tints for text and filled buttons so every label stays at 4.5:1 or better. Type scale, spacing, radii and sizes.
- `ui/format.ts`: display wording only ("Today 07:12", "9 h ago", "In use", "SKU"); stored and sent values never change.
- `ui/components/`: `Icon` (line icons drawn with react-native-svg; swap the set by replacing this file), `Primitives` (glass, buttons, pills, badges, segmented control, chips, search, fields, empty / loading / error states), `List` (sections and rows), `Screen` (navigation bar, screen and sheet frames), `TabBar`, `Overlay` (dialogs and HUD).
- Added dependencies, both bundled with Expo SDK 58 and available in Expo Go: `expo-blur` (glass) and `react-native-svg` (icons). Run `npm install` after pulling.

## Reservations and statuses

Two ERD gaps are closed by the backend (see `../backend/README.md`, "ERD amendments"), and the app follows them without any special screens:

- **Reserving stock.** Moving an outbound order from `pending` to `picking` (Edit on the order) reserves its stock. If a line is short, the server refuses with `INSUFFICIENT_STOCK` and the form shows which items are missing; nothing is reserved. `STOCK_RESERVATIONS` (`/stock-reservations`) is a read-only table (`derived` in the registry): nobody creates or edits a row by hand, so the list and detail screens hide Add / Edit / Delete for it. **Stock** shows `qty_reserved` and the available quantity (on hand minus reserved).
- **Warehouse and vehicle statuses.** The registry lists the allowed values (`active` / `inactive`, and `available` / `in_use` / `maintenance` / `out_of_service`), so forms show pickers instead of free text and validation rejects anything else. `in_use` is a **system value** (`systemValues` in the registry): the server sets it while a vehicle has a dispatched order, so the form never offers it, shows it as a read-only badge while it applies, and refuses to set or clear it before the request is sent (`selectableValues`, `isLockedValue` in `domain/rules/validation.ts`). The API enforces the same rules and stays the authority.

## Architecture

```
src/
  domain/              Plain TypeScript, no React, no HTTP.
    metadata/          entity registry = the ERD as data (fields, types, FKs, enums, mutability)
    rules/             form validation, movement rules, permissions, keys, relations
    models/, shared/   view types, AppError family, formatting
  application/
    ports/inbound/     Use-case interfaces the UI calls (AppUseCases)
    ports/outbound/    EntityRepository, AuthGateway, ScanGateway, NotificationGateway, SessionStorage
    usecases/          generic CRUD, auth, stock / scan, notifications, dashboard
    session/           in-memory session store
  adapters/
    inbound/ui/        React Native screens, components, hooks, navigation (call use cases only)
    outbound/http/     fetch client + REST implementations of the outbound ports
    outbound/storage/  secure-store and in-memory session storage
  infrastructure/      config (EXPO_PUBLIC_*), composition root (container.ts)
App.tsx, index.ts      entry point: builds the container, restores the session, renders the UI
```

Rules, enforced by `tests/architecture/dependency-rules.test.ts`:

- Dependencies point inward only (`infrastructure → adapters → application → domain`).
- `domain` and `application` import no React, React Native, Expo or HTTP code.
- Screens and components never call `fetch`/axios and never import an outbound adapter; they receive `AppUseCases` from context. Only `infrastructure/container.ts` knows which adapter implements which port.

Validation lives in the domain (types, required fields, enums, lengths, movement shape), so the UI shows field errors before any request; server errors come back as `AppError` with the same `{ code, message, issues }` shape and are displayed per field.

## Extending

- **New ERD column**: add it to the entity in `src/domain/metadata/entity-registry.ts`. Lists, detail, forms and validation pick it up.
- **New ERD table**: add its name to `entity-names.ts`, an entry in the registry, role grants in `permissions.ts`, and (optionally) a menu entry in `MoreScreen`. CRUD screens work without further code.
- **Different data source** (offline cache, GraphQL, a mock): implement `EntityRepository` (and the other ports) and swap it in `infrastructure/container.ts`. Use cases and screens do not change.
- **New behaviour**: add a use case under `application/usecases`, expose it on `AppUseCases`, wire it in `create-use-cases.ts`, call it from a screen.

## Notes and limits

- Date-time fields are typed as ISO text (e.g. `2026-01-31T14:30`); there is no native date picker yet.
- A picking order cannot be deleted, and an order's warehouse cannot change once it has left `pending`; the server refuses and the message is shown on the screen.
- Offline use is not implemented: a failed request shows a message and can be retried.
- Push notifications are not implemented; notifications are the in-app inbox from the API.
- The entity registry and role matrix are a hand-maintained mirror of the backend contract; if the backend schema changes, update them together.
