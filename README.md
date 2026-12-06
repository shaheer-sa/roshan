<p align="center"><img src="docs/cover.png" alt="Roshan - Know your units before the bill comes" width="100%"></p>

<h1 align="center">Roshan (روشن)</h1>
<p align="center"><b>Know your units before the bill comes.</b></p>
<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-1e4fd8">
</p>

Roshan is a mobile-first web app that helps Pakistani households keep their electricity use under control. In Pakistan, a household that stays at or below **200 units** a month pays the much cheaper *protected* tariff - one unit over and the whole bill jumps. Most families only find out how many units they used when the bill arrives.

Roshan lets the household photograph the meter, see units used and units left before 200, get a forecast for the month, plan appliance hours, understand every charge on the bill, and check the bill against their own dated meter photos before paying.

- **Live app:** <https://roshan-peach.vercel.app/>
- **Figma design:** <https://www.figma.com/design/q4CBUi4u56yJGDUNNutFsu/Roshan>
- **Figma prototype:** <https://www.figma.com/proto/q4CBUi4u56yJGDUNNutFsu/Roshan?node-id=225-251&starting-point-node-id=225%3A251>

---

## Screens

| Home | Reading confirmation | Usage history |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="240"> | <img src="docs/screenshots/reading.png" width="240"> | <img src="docs/screenshots/usage.png" width="240"> |
| **Appliance planner** | **Bill explorer** | **Bill check** |
| <img src="docs/screenshots/planner.png" width="240"> | <img src="docs/screenshots/bill.png" width="240"> | <img src="docs/screenshots/bill-check.png" width="240"> |

## Features

**Core task 1 - Record a meter reading**
- Live camera with a guide frame and a “Which number should I photograph?” help sheet
- Blurry photos are rejected on the device (variance of the Laplacian), with a clear message
- The reading is shown digit by digit, the uncertain digit is highlighted, and a reading lower than the last one is blocked
- Camera permission denied -> "Open Settings" or "Type it myself"

**Core task 2 - Check a bill**
- Photograph the bill, confirm the details (the uncertain field must be checked first)
- The bill is compared with the household’s own dated meter photo: meter number, present reading and billing period
- The result comes first (“Your bill is 57 units too high”), then each check with the evidence
- A four-step complaint guide that prepares the evidence and complaint text to share

**Core task 3 - Plan appliance use**
- Add appliances with type, size, inverter and hours per day (0-24, validated)
- A day planner where each block can be dragged, or changed with `-` / `+` buttons
- Expected units and the Safe / Careful / Danger status update instantly

**Also included**
- Home dashboard with slab gauge, units left, forecast with range, days to reading and expected bill
- 12-month usage chart with the 200-unit line, and a plain-language explanation of every bill charge (also in Urdu)
- Alerts built from the household’s own data, with on/off settings
- Email and password sign-in, guest mode, profile, household preview, language switch, and confirmed meter-change / reset / account-deletion controls
- Loading, empty, error, success, disabled and offline states on every screen

## Install and run locally

```bash
git clone https://github.com/shaheer-sa/roshan.git
cd roshan
npm install
cp .env.example .env.local   # on Windows: copy .env.example .env.local, then fill in the values
npm run dev
```

Open <http://localhost:3000>. Apply `supabase/migrations/001_initial_schema.sql`, `supabase/migrations/002_meter_consistency.sql` and `supabase/migrations/003_bill_history_and_speed.sql` in order in your Supabase SQL Editor for database persistence.

### Environment variables

Set these variable names in `.env.local` (and in Vercel for deployment; see `.env.example`, with no real values committed):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`
- `ALLOW_PUBLIC_SIGNUP`

### Commands

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the development server (`http://localhost:3000`) |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run Next.js lint (`next lint`) |

## Test login

Use **Continue as guest** to try the app with demo data (`localStorage` key `roshan-guest-state-v1`). Public sign-up is turned off on the live demo. The evaluator login is shared privately with the instructor on Google Classroom.

On **Profile -> Start fresh**, you can clear household data; **Profile -> Delete my data** permanently deletes an authenticated account after password confirmation or resets guest data.

## How the numbers are worked out

| Value | Method |
| --- | --- |
| Units used | Latest reading - reading on the last bill |
| Forecast | Units used + (average daily use over the last 7 days × days left in the 30-day cycle), shown with a range |
| Status | **Safe** below 200, **Careful** from 200 to 210, **Danger** above 210 or once 200 is passed |
| Expected bill | Forecast × average rupees per unit on the last bill |
| Appliance units | kW × count × hours per day × 30 |

Authenticated user data is stored in **Supabase PostgreSQL** via validated Next.js API Route Handlers (`app/api/*`); **Guest mode** stays local in `localStorage` (`roshan-guest-state-v1`). See [docs/BACKEND.md](docs/BACKEND.md) for full database table and endpoint documentation.

## Project structure

```
app/                 one folder per screen (App Router)
  page.tsx           S1  Splash and language
  onboarding/        S2  Onboarding
  login/             S3  Sign-up / login
  home/              S4  Home dashboard
  camera/            S5  Camera capture (meter and bill)
  bill/details/      S6  Bill details
  reading/           S7  Reading confirmation
  usage/             S8  Usage history and forecast
  appliances/        S9  My appliances
  planner/           S10 Appliance planner
  bill/              S11 Bill explorer
  bill/check/        S12 Bill check
  complaint/         S13 Complaint guide
  alerts/            S14 Alerts
  profile/           S15 Profile, household and settings
  signed-out/        App-wide: session expired
  error.tsx          App-wide: server error
  api/               Route Handlers (auth, state, profile, readings, bills, appliances, account)
proxy.ts             Session cookie refresh & route protection
components/          Shared UI (buttons, top bar, bottom nav, dialog, toast, gauge, chart …)
lib/                 Sample data, calculations, validation, Supabase clients & app state
supabase/migrations/ SQL schema and Row Level Security policies
docs/                README images & BACKEND.md API/DB docs
```

## Design system

Colours, type and components match the Figma style guide.

| Token | Hex | Use |
| --- | --- | --- |
| Primary | `#1E4FD8` | Buttons, links, active tab (6.6:1 with white) |
| Accent | `#F5B700` | Logo and small highlights |
| Safe | `#15803D` | Passed checks, Safe status |
| Careful | `#B45309` | Unsure values, Careful status |
| Danger | `#B91C1C` | Errors, failed checks, Danger status |
| Text | `#111827` | Body text (17.7:1 on white) |

Inter for English and Noto Nastaliq Urdu for Urdu. Every status uses a word and an icon as well as colour, and touch targets are at least 48 px, following WCAG 2.2 AA.

## Tech stack

- [Next.js 16](https://nextjs.org/) (App Router, Route Handlers & `proxy.ts`), React 19, TypeScript
- [Supabase](https://supabase.com/) (PostgreSQL + Auth + Row Level Security via `@supabase/ssr`)
- [Zod](https://zod.dev/) server-side request validation
- Plain CSS with design tokens
- Fonts self-hosted through [Fontsource](https://fontsource.org): Inter, Noto Nastaliq Urdu
- Icons: [Lucide](https://lucide.dev)
- Languages: English and Urdu (right-to-left)
- Hosting: Vercel

## Who built what

| Member | Roll number | Role and work |
| --- | --- | --- |
| **Shaheer Ahmad** (group leader) | 24F-0538 | Design system, S5 camera, S6 bill details, S7 reading confirmation, S11 bill explorer, S12 bill check, Urdu version, report |
| **Hassan Amir** | 24F-0661 | S1 splash, S2 onboarding, S3 login, S14 alerts, S15 profile, app setup, GitHub and Vercel |
| **Moeen Arshad** | 24F-0511 | S4 home, S8 usage, S9 appliances, S10 planner, S13 complaint guide, charts and gauge |

Backend database schema, Row Level Security, RPCs, and API Route Handlers (`app/api/*`) are documented in [docs/BACKEND.md](docs/BACKEND.md).

FAST NUCES, Applied Human Computer Interaction (CS3014), Fall 2026

## Known limits

- Meter and bill photo reading is simulated (values are suggested and confirmed or edited by the user).
- Family sharing on the Profile screen is a demo preview.

## License

[MIT](LICENSE) © 2026 Shaheer Ahmad, Hassan Amir and Moeen Arshad
