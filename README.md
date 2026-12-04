<p align="center"><img src="docs/cover.png" alt="Roshan - Know your units before the bill comes" width="100%"></p>

<h1 align="center">Roshan (روشن)</h1>
<p align="center"><b>Know your units before the bill comes.</b></p>
<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-1e4fd8">
</p>

Roshan is a mobile-first web app that helps Pakistani households keep their electricity use under control. In Pakistan, a household that stays at or below **200 units** a month pays the much cheaper *protected* tariff - one unit over and the whole bill jumps. Most families only find out how many units they used when the bill arrives.

Roshan lets the household photograph the meter, see units used and units left before 200, get a forecast for the month, plan appliance hours, understand every charge on the bill, and check the bill against their own dated meter photos before paying.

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
- Camera permission denied → “Open Settings” or “Type it myself”

**Core task 2 - Check a bill**
- Photograph the bill, confirm the details (the uncertain field must be checked first)
- The bill is compared with the household’s own dated meter photo: meter number, present reading and billing period
- The result comes first (“Your bill is 57 units too high”), then each check with the evidence
- A four-step complaint guide that prepares the evidence and complaint text to share

**Core task 3 - Plan appliance use**
- Add appliances with type, size, inverter and hours per day (0-24, validated)
- A day planner where each block can be dragged, or changed with − / + buttons
- Expected units and the Safe / Careful / Danger status update instantly

**Also included**
- Home dashboard with slab gauge, units left, forecast with range, days to reading and expected bill
- 12-month usage chart with the 200-unit line, and a plain-language explanation of every bill charge (also in Urdu)
- Alerts built from the household’s own data, with on/off settings
- Phone sign-in with a one-time code, guest mode, profile, household members, language switch, “Delete my data” with confirmation
- Loading, empty, error, success, disabled and offline states on every screen

## Try it

```bash
git clone https://github.com/shaheer-sa/roshan.git
cd roshan
npm install
npm run dev
```

Open <http://localhost:3000>, or try the live app at **<https://roshan-peach.vercel.app/>**. The app is designed for a phone screen; on a laptop it is shown in a phone-sized frame.

**Test login:** any 11-digit number starting with `03` (for example `03001234567`), then the code **`123456`**. You can also tap **Continue as guest**.

The app starts with a sample household (readings, a recent bill and five appliances) so every screen has realistic content. **Profile → Start fresh** shows the empty states, and **Profile → Delete my data** resets everything.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |

## How the numbers are worked out

| Value | Method |
| --- | --- |
| Units used | Latest reading − reading on the last bill |
| Forecast | Units used + (average daily use over the last 7 days × days left in the 30-day cycle), shown with a range |
| Status | **Safe** below 200, **Careful** from 200 to 210, **Danger** above 210 or once 200 is passed |
| Expected bill | Forecast × average rupees per unit on the last bill |
| Appliance units | kW × count × hours per day × 30 |

All data is kept in the browser (`localStorage`); nothing is sent to a server.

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
components/          Shared UI (buttons, top bar, bottom nav, dialog, toast, gauge, chart …)
lib/                 Sample data, calculations, alerts and app state
docs/                README images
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

- [Next.js 14](https://nextjs.org/) (App Router), React 18, TypeScript
- Plain CSS with design tokens
- Fonts self-hosted through [Fontsource](https://fontsource.org): Inter, Noto Nastaliq Urdu
- Icons: [Lucide](https://lucide.dev)
- Hosting: Vercel

## Team

| Member | Roll number | Screens |
| --- | --- | --- |
| **Shaheer Ahmad** (group leader) | 24F-0538 | S5 Camera Capture, S6 Bill Details, S7 Reading Confirmation, S11 Bill Explorer, S12 Bill Check |
| **Hassan Amir** | 24F-0661 | S1 Splash and Language, S2 Onboarding, S3 Sign-up / Login, S14 Alerts, S15 Profile |
| **Moeen Arshad** | 24F-0511 | S4 Home, S8 Usage History, S9 My Appliances, S10 Appliance Planner, S13 Complaint Guide |

FAST NUCES, Applied Human Computer Interaction (CS3014), Fall 2026

## Current limitations

- Reading recognition is simulated: the value shown on the confirmation screen is worked out from the household’s recent readings, and the user confirms or corrects it.
- Sign-in uses a fixed demo code; no SMS is sent.
- Data lives on the device only, so it does not sync between phones yet.

## License

[MIT](LICENSE) © 2026 Shaheer Ahmad, Hassan Amir and Moeen Arshad
