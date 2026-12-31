<div align="center">

<img src="docs/hopp-logo.svg" alt="Hopp" height="72" />

**Groceries delivered in minutes.**<br/>
A full-stack quick-commerce platform with live road-snapped delivery tracking, wallet + UPI checkout, and an AI shopping assistant.

[![Live Website](https://img.shields.io/badge/Live%20Website-hopp--store.vercel.app-ff385c?style=for-the-badge&logo=vercel&logoColor=white)](https://hopp-store.vercel.app)
[![API Health](https://img.shields.io/badge/API-Render-222222?style=for-the-badge&logo=render&logoColor=white)](https://hopp-quickcommerce.onrender.com/health)
[![License: MIT](https://img.shields.io/badge/License-MIT-ff385c?style=for-the-badge)](LICENSE)

![Next.js](https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-404040?style=flat-square&logo=express&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![Razorpay](https://img.shields.io/badge/Razorpay-0C2451?style=flat-square&logo=razorpay&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-8E75B2?style=flat-square&logo=googlegemini&logoColor=white)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fs0UMo%2FHopp-QuickCommerce&project-name=hopp&repository-name=Hopp-QuickCommerce&env=NEXT_PUBLIC_API_URL,NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,NEXT_PUBLIC_RAZORPAY_KEY_ID)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/s0UMo/Hopp-QuickCommerce)

<br/>

<img src="docs/hopp-storefront.png" alt="Hopp storefront" width="900" />

</div>

<br/>

## Contents

[Features](#features) · [Portals](#four-role-portals) · [Architecture](#architecture) · [Tech stack](#tech-stack) · [Getting started](#getting-started) · [Deployment](#deployment) · [Project structure](#project-structure)

---

## Features

| | |
|---|---|
| **Fast shopping** | Category browsing, instant search suggestions, double-sided price filter, SKU limits, slide-over cart. |
| **Live tracking** | Leaflet + OpenStreetMap pin-drop addresses and a rider that follows real roads via OSRM. |
| **Secure payments** | Razorpay UPI/Card and an atomic Hopp Wallet, with server-side price and stock validation. |
| **AI assistant** | `pgvector` semantic search with Gemini embeddings, plus an optional Groq fallback. |
| **Order handoff** | 4-digit delivery OTP, real-time order status, order sound on success. |
| **Onboarding** | Partner With Us and Ride With Us pages, plus Terms, Privacy and Cookie policies. |

## Four role portals

| Role | Route | What they do |
|---|---|---|
| **Customer** | `/` | Browse, search, check out, track orders. |
| **Warehouse** | `/warehouse` | Live fulfilment queue, stock updates, product CRUD. |
| **Delivery agent** | `/delivery` | Claim jobs, follow the route, confirm delivery with OTP. |
| **Admin** | `/admin` | KPIs, users and roles, warehouses, catalog re-index, Test Mode simulator. |

Roles are enforced with RBAC on both the API and the frontend route guards.

## Architecture

```mermaid
flowchart LR
  U[Browser] --> W["Next.js on Vercel"]
  W --> A["Express API on Render"]
  W --> S[("Supabase Auth, Postgres, Realtime")]
  A --> S
  A --> R[Razorpay]
  A --> G["Gemini / Groq"]
  A --> C[("Cloudflare R2")]
  W --> M["OpenStreetMap + OSRM"]
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, Zod |
| Data and auth | Supabase (Postgres, Auth, Realtime, pgvector, RLS) |
| Maps | Leaflet, OpenStreetMap, Nominatim, OSRM |
| Payments | Razorpay (test mode) and atomic wallet RPC |
| AI | Gemini `gemini-embedding-001`, Groq fallback |
| Storage | Cloudflare R2 |
| Hosting | Vercel (web) and Render (API) |

## Getting started

**Prerequisites:** Node.js `>= 20`, pnpm, and free accounts for Supabase, Razorpay (test mode) and Google AI Studio. Cloudflare R2 is optional locally.

```powershell
# 1. Install
pnpm install

# 2. Configure (copy and fill in)
#    apps/api/.env.example  ->  apps/api/.env
#    apps/web/.env.example  ->  apps/web/.env.local

# 3. Seed the catalog
pnpm --filter @hopp/ingest ingest -- --skip-r2 --skip-embeddings

# 4. Run
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/health

Run [`supabase/migrations`](supabase/migrations) in the Supabase SQL editor first, then enable **Email OTP** and **Google** under Authentication, adding `http://localhost:3000/auth/callback` and your production `/auth/callback` as redirect URLs. See [`supabase/README.md`](supabase/README.md) for the schema overview.

Razorpay test credentials: UPI `success@razorpay`, or RuPay card `6070 9500 0000 0008`, expiry `12/30`, CVV `123`, OTP `123456`.

```powershell
pnpm typecheck
pnpm lint
pnpm build
```

## Deployment

**Backend on Render** (uses [`render.yaml`](render.yaml)). Set:
`FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_*`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `GEMINI_API_KEY` (optional `GROQ_API_KEY`). Keep `ENABLE_DEMO_ROLE_SWITCH=false` in production.

**Frontend on Vercel** (uses [`vercel.json`](vercel.json)). Set:
`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`.

Then add the Vercel URL to `FRONTEND_URL` on Render and to the Supabase redirect URLs.

> Render's free tier sleeps when idle. A keep-alive ping to `/health` every 14 minutes avoids cold starts.

## Project structure

```text
apps/
  web/         Next.js storefront and role portals
  api/         Express API (payments, wallet, orders, chat)
packages/
  shared/      Shared types, Zod schemas, enums
scripts/
  ingest/      Catalog seeding and embedding indexer
supabase/
  migrations/  Schema, pgvector RPC, RLS and security hardening
docs/          README assets
```

## License

Released under the [MIT License](LICENSE).
