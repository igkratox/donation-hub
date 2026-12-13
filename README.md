# Donation Hub (Reusable Multi-Project Donation Panel + Telegram Approval)

A centralized donation panel & leaderboard system you can embed into **any future project** (React/Next.js or Plain HTML/JS).

## Features
- **Payment Methods:** bKash, Nagad, Rocket (1-click copy), Universal Bangla QR (preview + 1-click download), and Visa/Mastercard external checkout link (Ko-fi / Buy Me a Coffee / Lemon Squeezy).
- **Telegram Verification:** Every donation submission sends a message (with optional screenshot) and **Approve / Reject** inline buttons to your Telegram.
- **Live Per-Project Leaderboard:** Clicking **Approve** in Telegram immediately marks the donation `approved` and displays it on that specific project's leaderboard.
- **Universal Embed:** Drop a 2-line `<script>` tag into any HTML page or import `<DonationPanel />` in React/Next.js.

---

## Setup Guide

### 1. Supabase Setup
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the contents of [`supabase/schema.sql`](./supabase/schema.sql).
3. Go to **Project Settings -> API** and copy:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`)

### 2. Telegram Bot Setup
1. Message [@BotFather](https://t.me/BotFather) on Telegram and run `/newbot` to get `TELEGRAM_BOT_TOKEN`.
2. Message [@userinfobot](https://t.me/userinfobot) to get your numeric `TELEGRAM_ADMIN_CHAT_ID`.
3. Send `/start` to your newly created bot so it can message you.

### 3. Configure Environment & Bangla QR
1. Copy `.env.example` to `.env.local` and fill in your values:
   ```bash
   cp .env.example .env.local
   ```
2. Replace `public/bangla-qr.svg` with your real bKash Bangla QR image (e.g. `public/bangla-qr.png`) and set `NEXT_PUBLIC_BANGLA_QR_URL=/bangla-qr.png`.

### 4. Deploy to Vercel & Register Telegram Webhook
1. Push this folder to GitHub and deploy on [vercel.com](https://vercel.com) with all `.env.local` variables added in Vercel **Settings -> Environment Variables**.
2. Register your Telegram webhook (replace `<BOT_TOKEN>`, `<YOUR_DOMAIN>`, and `<WEBHOOK_SECRET>`):
   ```bash
   curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{
       "url": "https://<YOUR_DOMAIN>/api/telegram/webhook",
       "secret_token": "<WEBHOOK_SECRET>"
     }'
   ```

---

## Using in Future Projects

### Plain HTML / Any Website
```html
<div id="donation-hub" data-project="my-app" data-name="My App"></div>
<script src="https://<YOUR_DOMAIN>/embed.js"></script>
```

### React / Next.js
Copy `src/components/DonationPanel.tsx` and `src/config/payment.ts`, or embed via `embed.js`, passing `apiBaseUrl="https://<YOUR_DOMAIN>"` and a unique `projectId` for each project.
