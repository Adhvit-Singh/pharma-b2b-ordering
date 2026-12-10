# Pharma B2B Ordering Platform

A B2B ordering system for a pharmaceutical wholesaler and the retail pharmacies it supplies. Pharmacies sign up with their phone number, wait for admin approval, browse the catalog and order on credit from a mobile app. The distributor runs everything from a web dashboard.

> **Demo version.** This repo is a cleaned-up portfolio copy of a system built for a real distributor. All company details, products, prices and customers here are **fictional** (see `scripts/seed-demo.ts`). The real client data stays in a private repository.

![CI](https://github.com/Adhvit-Singh/pharma-b2b-ordering/actions/workflows/ci.yml/badge.svg)

**Live demo (admin dashboard):** https://pharma-b2b-demo.onrender.com  
Log in with phone `9000000000` and password `demo1234`. The data is fictional and resets whenever the server restarts.  
<sub>Free hosting: the server sleeps when idle, so the first load can take about a minute.</sub>

| Product catalog | Live orders |
|---|---|
| ![Product catalog](docs/images/dashboard-products.jpg) | ![Live orders](docs/images/dashboard-orders.jpg) |

## Features

**Mobile app (Expo / React Native)**
- Phone-number login with Firebase OTP; new pharmacies register and wait for approval
- Catalog with search and filters by category and body system
- Cart with a ₹2,500 minimum order value, discount codes ("schemes"), and order history with live status
- GST invoice generated on the phone as a PDF (`expo-print`)
- Push notifications when an order is accepted, rejected or shipped

**Admin dashboard (Next.js)**
- Approve or reject pharmacy accounts, set each one's credit limit and balance
- Product management, including bulk import from Excel
- Order pipeline: Placed → Accepted → Processing → Shipped → Completed, or Rejected. Stock is deducted on acceptance and restored on rejection.
- Discount schemes (percentage or flat) with date ranges, minimum order, a global usage limit and a per-customer limit
- Active admin sessions, with per-session revoke

**Server rules** (`src/lib/orders.ts`)
- The server re-prices every order from the database. It never trusts prices, totals or quantities sent by the app.
- Quantities must be whole numbers from 1 to 10,000, and unknown products are rejected.
- Minimum order value, credit limit and scheme limits are enforced in one SQLite transaction.
- Flat 12% GST, and the same rate on the order and the invoice.

## Architecture

```mermaid
flowchart LR
    M["Mobile app<br/>Expo + Zustand"] -- "Bearer session" --> API["Next.js API routes"]
    W["Admin dashboard<br/>Next.js + Tailwind"] -- "httpOnly JWT cookie" --> API
    M -- "OTP" --> F["Firebase Auth"]
    API -- "verify ID token" --> F
    API --> DB[("SQLite<br/>better-sqlite3")]
    API -- "push" --> E["Expo Push"]
    API -. "optional webhook" .-> WA["WhatsApp bot"]
```

- **Auth.**
  - Customers log in on the phone with Firebase OTP. The server checks the Firebase ID token and issues a session ID stored in SQLite (maximum 4 devices per account).
  - Admins log in with phone and password (bcrypt). They get a signed JWT in an httpOnly cookie, backed by a revocable session row.
  - A Next.js 16 `proxy` guards the dashboard pages, and every API route checks permissions again.
- **Database.** SQLite in WAL mode with schema migrations at startup. That's plenty for the target of about 1,000 pharmacies and a 4,000-product catalog.
- **Catalog import tools** (`scripts/`). These are Python and Node scripts used to build the original catalog from a supplier's Excel price lists and a PDF brochure: parsing, fuzzy name matching, and extracting images from the PDF. They need those private files, so they don't run in this demo.

## Run it locally

Requires Node 22 or newer.

```bash
npm install
cp .env.example .env.local      # set JWT_SECRET; Firebase is optional for the dashboard
npm run seed:demo               # fictional catalog, customers and an admin
npm run dev                     # http://localhost:3000
```

Then log in to the dashboard with phone `9000000000` and password `demo1234`.

The mobile app is in `mobile/` (`npm install && npm start`). Customer login needs a Firebase project with Phone Auth enabled; see the comments in `mobile/app.config.js`.

## Tests

```bash
npm test        # Vitest: order rules, schemes, credit limits, invoice and upload access
npm run lint
```

CI runs lint, the tests and a production build on every push.

## Not built yet

- **Payment reminders.** The WhatsApp message templates for 55-day and 60-day credit reminders exist (`src/lib/whatsapp.ts`), but nothing schedules them.
- **WhatsApp.** Messages are only sent if `OPENWA_WEBHOOK_URL` points at a bot; otherwise they're logged.
- **Online payment.** There's none. Orders run on manual credit that the admin adjusts.
- **Typing.** Existing code still has about 60 `any` types; they show as lint warnings.

## Tech stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4, SQLite (better-sqlite3), jose (JWT), bcrypt, Firebase Admin, Expo 54 / React Native 0.81, Zustand, Vitest, GitHub Actions.

## Author

**Adhvit Singh**, [GitHub](https://github.com/Adhvit-Singh)

## License

© Adhvit Singh. All rights reserved. The code is public for portfolio review only; please don't copy or reuse it without asking.
