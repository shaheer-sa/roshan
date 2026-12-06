# Roshan Backend Architecture & API Documentation

## 1. Technology Stack
- **Framework:** Next.js `16.5.0` (App Router, Route Handlers, `proxy.ts`), React `19.3.1`, TypeScript `5.6.3`
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth (`@supabase/supabase-js`, `@supabase/ssr`)
- **Validation:** Zod (`zod`) + PostgreSQL `CHECK` constraints, triggers, and atomic RPCs

---

## 2. Environment Variables (`roshan/.env.local`)

Create `roshan/.env.local` (gitignored; see `.env.example`):

| Variable | Visibility | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (browser + server) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public (browser + server) | Supabase publishable key (or legacy anon key; `NEXT_PUBLIC_SUPABASE_ANON_KEY` also supported) |
| `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** (never `NEXT_PUBLIC_*`) | Privileged key (`sb_secret_...` or legacy `service_role`) used strictly in `lib/supabase/admin.ts` (`import "server-only"`) for server-validated writes & account deletion |
| `ALLOW_PUBLIC_SIGNUP` | Optional server flag | Set `"false"` in production if restricting open registration (pre-created verified evaluator accounts + Guest mode remain active; real `POST /api/auth/signup` remains active when enabled) |

---

## 3. Authentication & Session Flow
- **Method:** Real Email & Password authentication (`supabase.auth.signUp` and `supabase.auth.signInWithPassword`) stored in HTTP cookies managed by `@supabase/ssr`.
- **Controlled Public Deployment Recommendation:** Never leave unrestricted public signup enabled with **Confirm email = OFF** on a public URL. For public university evaluation, either:
  1. **Recommended (Zero-SMTP Reliable Evaluation):** In Vercel set `ALLOW_PUBLIC_SIGNUP=false` (and keep **Confirm email = ON** in Supabase Auth), provide dedicated pre-confirmed synthetic evaluator accounts created in Supabase Dashboard (`Authentication -> Users -> Add user`), and keep Guest Mode active; **or**
  2. **Public Email Verification:** Keep **Confirm email = ON** in Supabase Auth, configure SMTP delivery in Supabase Auth, and leave `ALLOW_PUBLIC_SIGNUP` unset/`true` (`/login` handles `needsEmailConfirmation` cleanly).
- **Session Refresh & Protection:**
  - `proxy.ts` refreshes auth cookies via `supabase.auth.getUser()` and redirects unauthenticated non-guest requests away from protected app routes to `/login` (or `/signed-out` if an expired session cookie is detected).
  - Every protected API route independently calls `supabase.auth.getUser()` and never relies solely on `proxy.ts` or the guest cookie.
  - Client state (`lib/store.tsx`) uses `sessionEpochRef` and `AbortController` so delayed async responses from a previous session can never overwrite logged-out or switched-account state.
- **Guest Mode:** Tapping **Continue as guest** sets cookie `roshan-guest=1` and persists sample household data locally under `localStorage` key `roshan-guest-state-v1`. Guest mode never writes to Supabase and cannot access authenticated user records.
- **Logout & Account Deletion:**
  - `POST /api/auth/logout` signs out of Supabase Auth, clears cookies, and wipes client memory and `localStorage` household caches.
  - `DELETE /api/account` requires `{ confirm: "DELETE", password }`, re-authenticates the user's current password, and deletes `auth.users` via `supabaseAdmin.auth.admin.deleteUser()` (cascading to all 4 tables).

---

## 4. Database Tables (`supabase/migrations/001_initial_schema.sql`)

| Table | Purpose | Key Columns & Types | Constraints & Triggers |
| --- | --- | --- | --- |
| `public.profiles` | User profile, meter number, language, settings, dismissed alerts, 12-month history | `id uuid PK` (`FK -> auth.users`), `full_name text`, `phone text`, `meter_number text`, `lang text`, `onboarded boolean`, `photo_reminder boolean`, `warning_200 boolean`, `dismissed_alerts text[]`, `history jsonb`, `updated_at timestamptz` | `full_name` 1–80 chars; `phone ~ '^03[0-9]{9}$'`; `meter_number ~ '^[0-9]{8}$'`; `lang IN ('en','ur')`; auto-created on signup via `handle_new_user()` trigger |
| `public.meter_readings` | Chronological kWh readings | `id uuid PK`, `user_id uuid FK`, `value integer`, `reading_date timestamptz`, `source text`, `created_at timestamptz` | `value` 0–99999; `source IN ('photo','typed','bill')`; `trg_validate_meter_reading` uses `pg_advisory_xact_lock` per user to enforce non-future dates & chronological monotonicity under concurrent writes |
| `public.bills` | Complete bills & incomplete scanned bills | `id uuid PK`, `user_id uuid FK`, `billing_month text`, `meter_number text`, `previous_reading integer`, `present_reading integer`, `reading_date timestamptz`, `period_days integer`, `charges jsonb`, `is_complete boolean`, `checked boolean`, `check_status text`, `discrepancy_units integer`, `created_at timestamptz` | `meter_number ~ '^[0-9]{8}$'`; readings 0–99999; `present_reading >= previous_reading` when present; `period_days` 1–90; `trg_validate_bill_row` blocks impossible/future PKT dates; distinguishes incomplete scanned bills (`is_complete = false`) from complete bills |
| `public.appliances` | Household appliances & planned daily hours | `id uuid PK`, `user_id uuid FK`, `type text`, `label text`, `detail text`, `count integer`, `kw numeric(6,3)`, `hours numeric(4,1)`, `created_at timestamptz` | `type IN ('AC','Fan','Fridge','Motor','Iron','Lights')`; `count` 1–50; `kw` `> 0` and `<= 25`; `hours` 0–24 |

### Atomic Server RPC Functions (`EXECUTE` granted ONLY to `service_role`)
- `public.update_appliance_plan(p_user_id, p_updates)` — Validates ownership and `0..24` hours across all planner items inside one atomic PostgreSQL transaction.
- `public.save_bill_with_baseline(...)` *(updated in `002_meter_consistency.sql`)* — Atomically saves bill details without fabricating `previous_reading`/`charges` and records a `"bill"` baseline reading in `meter_readings` **only when the bill's meter number matches the household meter** and is chronologically consistent. Mismatched-meter bills still save cleanly for S12 Bill Check, never pollute consumption baselines, and are excluded from `expectedBill()`.
- `public.save_bill_with_baseline(..., p_history_entry)` *(added in `003_bill_history_and_speed.sql`)* — Same as above, plus: adds the bill's units to `profiles.history` (12-month Usage chart, newest 12 months kept), fills a missing previous reading from the last bill baseline, and does **not** use an overbilled reading (higher than the nearest meter photo within 3 days) as the usage baseline, so later correct photos are never blocked. The API falls back to the older 9-argument function if 003 has not been applied yet.
- `public.change_household_meter_with_reset(...)` *(added in `002_meter_consistency.sql`)* — Atomically clears `meter_readings`, `bills`, and `history` while updating `profiles.meter_number`, preventing readings from different meters from mixing.
- `public.reset_user_household(p_user_id)` — Atomically deletes `meter_readings`, `bills`, and `appliances` and clears `dismissed_alerts`/`history` on `profiles` after UI dialog confirmation.

---

## 5. Security Policies
- **Row Level Security (RLS) & Explicit Privileges:** RLS is enabled on all 4 tables with `SELECT` policies scoped to `auth.uid() = id` / `auth.uid() = user_id`. `INSERT`, `UPDATE`, and `DELETE` are `REVOKED` from `public`, `anon`, and `authenticated`, and explicitly granted to `service_role`. `EXECUTE` on all trigger and RPC functions is revoked from `PUBLIC`, `anon`, and `authenticated` and granted solely to `service_role` for the 3 RPC functions.
- **Timezone & Date Validation:** `isValidReadingDate()` (`lib/validation.ts`) and SQL triggers validate calendar dates against `Asia/Karachi` (`UTC+5`), rejecting impossible calendar dates (e.g., `2026-02-30`) and future dates/timestamps (`> now + 1 minute`).
- **Server-Only Privileged Writes:** `lib/supabase/admin.ts` (`import "server-only"`) is never exposed to browser code and executes writes only after `requireAuthUser()` verifies `auth.getUser()`, verifies same-origin (`Origin`/`Referer`/`Sec-Fetch-Site`), validates inputs with strict Zod schemas (`.strict()` rejects unknown fields), and scopes queries by the verified `user.id`.
- **No Personalized Response Caching:** All API JSON responses return `Cache-Control: private, no-cache, no-store, must-revalidate, max-age=0`.

---

## 6. API Endpoints (`app/api/*`)

| Method & Path | Auth | Request / Purpose | Validation & Status Codes |
| --- | --- | --- | --- |
| `GET /api/health` | Public | Reports whether Supabase public/admin env vars are configured | `200` JSON (no secrets) |
| `POST /api/auth/signup` | Public | Creates account with `{ email, password, fullName?, phone?, lang? }` (returns `403` when `ALLOW_PUBLIC_SIGNUP=false`) | Valid email, password `>= 8` chars, `03XXXXXXXXX` phone; `201` / `400` / `403` / `409` |
| `POST /api/auth/login` | Public | Signs in with `{ email, password }` and sets HTTP cookies | `200` / `400` / `401` |
| `POST /api/auth/logout` | Optional | Signs out locally (`scope: "local"`) and clears auth & guest cookies | `200` |
| `GET /api/state` | Required | Bootstraps profile, readings, matching household bill, latest `scanned` bill, appliances, history, dismissed alerts | RLS `SELECT` scoped to `user.id`; `200` / `401` |
| `POST /api/state` | Required | `{ action: "reset" }` atomically resets household via `reset_user_household` RPC ("Start fresh") | `200` / `400` / `401` |
| `PATCH /api/profile` | Required | Updates allowlisted profile fields, meter number (`409` if readings/bills exist unless `resetHouseholdOnMeterChange: true`), language, settings, or `dismissAlertId` | Rejects unrecognized keys; atomically resets readings/bills on confirmed meter change; `200` / `400` / `401` / `409` |
| `POST /api/readings` | Required | Saves `{ value, source, readingDate? }` | `0..99999`, valid PKT date not in future, chronological order (`422` if lower than prior reading) |
| `POST /api/bills` | Required | Atomically saves scanned or complete bill + `"bill"` baseline reading via `save_bill_with_baseline` RPC | 8-digit meter, 3–40 char month, `0..99999`, `presentReading >= previousReading`, `periodDays` 1–90, valid PKT date; `201` / `400` / `422` |
| `PATCH /api/bills` | Required | `{ billId }` computes & persists bill check against profile meter & dated meter readings | Ownership check; `200` / `404` |
| `POST /api/appliances` | Required | Creates appliance from `{ type, size?, inverter?, count?, hours }` | `hours` `0..24`, `count` `1..50`; **computes canonical `kw` server-side** (rejects spoofed `kw`); `201` / `400` |
| `PATCH /api/appliances` | Required | Atomically batch-saves `{ updates: [{ id, hours }] }` via `update_appliance_plan` RPC | Atomic ownership & `0..24` check across **every** ID (all-or-nothing rollback); `200` / `400` / `403` |
| `DELETE /api/appliances?id=` | Required | Deletes one owned appliance by UUID | Verifies UUID & ownership; `200` / `400` / `404` |
| `DELETE /api/account` | Required | Permanently deletes user account & cascades all data | Requires `{ confirm: "DELETE", password }`, verifies current password, calls `admin.deleteUser()`; `200` / `400` / `403` |

---

## 7. Connected vs. Simulated / Local-Only Features
- **Backend-connected (Supabase PostgreSQL + Auth):** Sign up, log in, log out, session restore/expiry, account deletion, profile/meter number/language/alert settings, dismissed alerts, meter readings, bill details & bill check status, appliance add/delete, and planner hours.
- **Client-side only (real):** Camera capture (`getUserMedia`), Laplacian blur detection, electricity/forecast/bill/appliance math (`lib/calc.ts`), alert derivation (`lib/alerts.ts`), chart rendering, Web Share/clipboard complaint text, English/Urdu UI dictionary, and Guest mode (`localStorage`).
- **Simulated by design:** Meter & bill OCR digit extraction (labelled in UI as simulated estimates requiring user verification) and Household sharing on `/profile` (labelled as Demo preview).

## 8. Known Limitations & Resolved Security Posture
- **Dependencies:** Upgraded to `next@16.5.0`, `react@19.3.1`, `react-dom@19.3.1`, and `lucide-react@1.87.0`; `npm audit` reports `0` vulnerabilities.
- **No offline background sync queue:** Offline banner accurately informs the user that saving account changes requires an internet connection.
