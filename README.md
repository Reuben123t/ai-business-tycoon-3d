# AI Business Tycoon 3D

An interactive 3D business simulator web application built with **Next.js (App Router, TypeScript, Tailwind CSS)**, **Three.js**, **Supabase**, and **Vercel**.

Start with **$1,000** capital, choose from 7 selectable business types (Software Company, Finance Firm, Investment Fund, Commercial Bank, College / University, AI Research Lab, or Custom Venture), expand your 3D office/campus with upgrades, trade 5 financial instruments, manage an interactive fake email app backed by Supabase, automate operations using server-configured AI or your own BYOK API key (or the built-in deterministic rule engine), and compete for `#1` on the public leaderboard.

---

## Features

- **Interactive 3D Business World (`Three.js`)**: Dynamic 3D studio/trading floor/campus/vault/AI lab tailored to your business type and expanding visually as you purchase upgrades. Clickable 3D stations open the Email App, Upgrades, Investments, AI Automation, and Leaderboard.
- **$1,000 Starting Economy & 7 Business Types**: Deterministic simulation engine with 4 upgrade tracks (`talent`, `infrastructure`, `marketing`, `automation`), reputation scaling, and real-time net worth calculation.
- **Financial Investments**: Buy and sell 5 instruments (`Global Index ETF`, `Frontier AI & Tech`, `Sovereign Treasury Bond`, `Seed Venture Syndicate`, `Commercial & Campus REIT`) with live market tick updates and passive yields.
- **Fake Email App**: Receive, read, compose, reply to, and act on business opportunities and crises persisted in Supabase.
- **BYOK & Server AI Automation**: Supports OpenAI, Google Gemini, Anthropic, and SSRF-validated OpenAI-compatible endpoints. Player BYOK keys stay strictly in browser `localStorage` and are never persisted on the server or logged. Includes a built-in deterministic fallback rule engine when no key is provided.
- **Public Leaderboard**: No mandatory sign-up — pick a nickname/handle and submit your authoritative net worth score to compete for `#1`.

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and fill in your Supabase credentials (and optional server AI keys):
   ```bash
   cp .env.example .env.local
   ```
   > **Note**: Never commit `.env.local` or `Supabase.txt`. If Supabase env vars are omitted during local development, the backend automatically uses an in-memory fallback store so local testing still works.

3. **Apply the Supabase Postgres schema**:
   ```bash
   npm run db:setup
   ```
   This idempotently creates the `games`, `emails`, and `leaderboard` tables, indexes, and Row Level Security policies from `supabase/schema.sql`.

4. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Verification & Testing

- **Typecheck**: `npx tsc --noEmit`
- **Lint**: `npm run lint`
- **Unit & API Route Tests (Vitest)**: `npm test`
- **Production Build**: `npm run build`
- **End-to-End Browser Verification (Playwright)**: `npm run test:e2e`

---

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the project in Vercel (or run `vercel deploy`).
3. Configure the following Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (Server-only secret)
   - Optional: `AI_PROVIDER`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `AI_BASE_URL`, `AI_MODEL`
4. Ensure `npm run db:setup` has been run against your Supabase project.
