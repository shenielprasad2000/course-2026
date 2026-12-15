# AXS Inventory: Local Setup

## 1. Project overview

AXS Inventory is a warehouse and inventory management system with a Node.js / TypeScript / Express REST API (`backend/`) and an Expo React Native mobile app written in TypeScript (`frontend/`). Both follow Hexagonal Architecture (Ports & Adapters). The backend currently stores data in in-memory repositories, so no database is needed to run it locally.

## 2. Prerequisites

| Requirement | Version | Notes |
| --- | --- | --- |
| Node.js | Not specified (see section 6) | Required for both backend and frontend |
| npm | Not specified | The documented commands use `npm` and `npx` |
| Expo tooling | Expo SDK 58 | Run through `npx expo`; no global install is documented |
| Expo Go app or Android/iOS emulator | Must support Expo SDK 58 | Needed to open the mobile app; the Android bundle export is verified |
| Database | None | Persistence is in memory; data is lost when the backend restarts |
| Git | Any | To clone the repository |

## 3. Front end (`frontend/`)

### Dependencies

Only packages named in the project documentation are listed. The complete list must come from `frontend/package.json`.

| Package | Version | Purpose |
| --- | --- | --- |
| `expo` | SDK 58 (exact version not provided) | Expo framework and build tooling for the React Native app |
| `react-native` | Not provided | Native UI runtime |
| `react` | Not provided | Component library used by React Native |
| `expo-camera` | Not provided | Camera access for barcode scanning |
| `expo-secure-store` | Not provided | Stores the JWT session securely on the device |
| Navigation library (name not documented) | Not provided | Bottom tabs and screen navigation; package name to verify |

### Dev dependencies

| Package | Version | Purpose |
| --- | --- | --- |
| `typescript` | Not provided | Type-checking (the frontend is TypeScript) |
| Test runner (name not documented) | Not provided | Runs the frontend test suite (`npm test`, 161 tests; 166 with the UI redesign) |

### Installation and run commands

```bash
cd frontend
npm install
cp .env.example .env      # then set EXPO_PUBLIC_API_URL (see section 5)
npx expo start            # start the Expo dev server
npm test                  # run the test suite
```

On Windows Command Prompt, use `copy .env.example .env` instead of `cp`.

When running on a physical phone, `EXPO_PUBLIC_API_URL` must use your computer's LAN IP address, not `localhost`.

## 4. Back end (`backend/`)

### Dependencies

| Package | Version | Purpose |
| --- | --- | --- |
| `express` | Not provided | HTTP server and REST routing (`/api/v1/...`) |
| `zod` | Not provided | Validates request DTOs in the REST adapter |
| JWT library (name not documented) | Not provided | Issues and verifies HS256 tokens; may instead be built on `node:crypto` |

Password hashing uses scrypt, which is provided by Node's built-in `crypto` module, so no extra package is required for it.

### Dev dependencies

| Package | Version | Purpose |
| --- | --- | --- |
| `typescript` | Not provided | Compiler used by `npm run build` |
| Dev server / TS runner (name not documented) | Not provided | Powers `npm run dev` |
| Test runner (name not documented) | Not provided | Runs the backend test suite (`npm test`, 188 tests) |

### Installation and run commands

```bash
cd backend
npm install
cp .env.example .env      # assumed step; a .env.example exists
npm run dev               # starts the API on port 3000
npm test                  # run the test suite
npm run build             # compile TypeScript
```

The API base URL is `http://localhost:3000/api/v1`.

## 5. Environment variables

| Variable | Part | Required | Description |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Frontend | Yes | Backend API base URL including `/api/v1`, e.g. `http://192.168.1.20:3000/api/v1` |
| Backend variables (names not documented) | Backend | To verify | Defined in `backend/.env.example`; likely include the port and the JWT signing secret |

## 6. Assumptions / To verify

- **No package.json was provided.** All dependency tables are incomplete and every version is unknown. Replace them with the exact `dependencies` and `devDependencies` from `frontend/package.json` and `backend/package.json`.
- **Runtime vs dev classification** of the packages above follows common convention, not the actual files.
- **Node.js version** is not documented. Check `engines` in `package.json`, an `.nvmrc`, or the minimum Node version required by Expo SDK 58.
- **Package manager:** npm is assumed because all documented commands use it. Confirm which lock file is committed (`package-lock.json`, `yarn.lock` or `pnpm-lock.yaml`).
- **Navigation, JWT and test-runner packages** are referred to in the documentation only by function, not by name.
- **Backend environment variables:** copy and inspect `backend/.env.example`; variable names and defaults are not documented.
- **`react-native-web`** was used only in a separate working copy for the web preview. It is not confirmed as a dependency of the repository.
- **UI redesign:** the 25 changed files from `axs-inventory-redesign.zip` were not yet in the repository when the notes were written. They added no dependencies, but the test count differs (161 vs 166) depending on whether they have been applied.
- **Persistence:** data lives in memory only. A database adapter would add prerequisites (engine, connection variables) that are not covered here.
