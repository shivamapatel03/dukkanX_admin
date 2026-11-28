# DukaanX Super Admin Dashboard & Central Backend

Private Super Admin web console and central REST API backend for **DukaanX**, an offline-first Android POS application for Indian retail shop owners.

## Architecture & Offline-First Boundary

- **Neon PostgreSQL (Central Platform Only):** Stores administrator accounts/roles/permissions, shop owner profiles, shop registrations, device registrations, FCM tokens, subscription plans (`₹29/month`, `₹3,000/year`), Razorpay payment transactions & webhooks, notification campaigns, support tickets, coupons, app version configs, and immutable admin audit logs.
- **Android Room Database (Retail POS Source of Truth):** Products, barcodes, categories, stock/inventory, customers, purchase history, bills/invoices, GST calculations, sales reports, and shop preferences remain strictly local on each owner's Android device and are never uploaded or stored in Neon.

## Tech Stack

- **Web & API:** Next.js App Router, TypeScript, Tailwind CSS
- **Database:** Neon PostgreSQL + Drizzle ORM (`src/server/db/schema.ts`)
- **Integrations:** Razorpay (orders, HMAC signature verification, webhooks, refunds), Firebase Admin SDK (FCM push notifications), Mobile OTP (`msg91` / `twilio` / dev `console`), SMTP Transactional Email (`nodemailer`), TOTP MFA (`otpauth`).

## Setup & Database Migration

1. Copy `.env.example` to `.env.local` and configure your secrets (`DATABASE_URL`, JWT secrets, Razorpay keys, Firebase service account, OTP provider, SMTP):
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate SQL migrations and apply them to Neon PostgreSQL:
   ```bash
   npm run db:generate
   npm run db:migrate
   ```
4. Seed initial admin roles, Super Admin user, initial subscription plans (`₹29/mo`, `₹3,000/yr`), and default app configuration:
   ```bash
   npm run db:seed
   ```
5. Start the server:
   ```bash
   npm run dev
   ```

## Scheduled Jobs & Webhooks

- **Razorpay Webhook:** `POST /api/webhooks/razorpay` (verified via `x-razorpay-signature` and `RAZORPAY_WEBHOOK_SECRET`, deduplicated via `payment_webhook_events`).
- **Subscription Expiry & Scheduled Campaigns Cron:** `POST /api/cron/subscriptions` with `Authorization: Bearer <CRON_SECRET>`.

## API Documentation

- Live OpenAPI 3.1 JSON spec: `GET /api/docs`
- Interactive Explorer UI: `/api-docs` (inside the Super Admin console)

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
