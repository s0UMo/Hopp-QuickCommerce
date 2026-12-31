# Hopp Database Structure (Supabase / PostgreSQL + pgvector)

This directory contains the versioned, idempotent PostgreSQL migrations and schema documentation for **Hopp**.

## Directory Layout

```text
supabase/
├── README.md
└── migrations/
    ├── 20260101000000_init_hopp_schema.sql      # Core tables, pgvector HNSW index, Realtime, 4-role RLS
    ├── 20260102000000_hopp_wallet.sql           # Hopp Wallet balance column & ledger table
    └── 20260103000000_security_hardening.sql    # Column-level RLS locks, payment replay index, atomic RPCs
```

## Entity Relationships

```mermaid
erDiagram
    warehouses ||--o{ products : stocks
    warehouses ||--o{ profiles : staffs
    warehouses ||--o{ orders : fulfills
    profiles ||--o{ addresses : saves
    profiles ||--o{ orders : places
    profiles ||--o{ reviews : writes
    profiles ||--o{ wallet_transactions : records
    products ||--|| product_embeddings : embeds
    products ||--o{ order_items : includes
    products ||--o{ reviews : receives
    orders ||--|{ order_items : contains
```

## Tables Overview

| Table | Purpose | Key Constraints / Indexes |
|---|---|---|
| `warehouses` | Dark stores & pickup coordinates | `lat`, `lng`, `is_active` |
| `profiles` | 1:1 with `auth.users`; stores RBAC `role` (`customer`, `warehouse`, `delivery`, `admin`), `warehouse_id`, and `wallet_balance_inr` | Column-restricted self-update RLS (`full_name`, `avatar_url` only) |
| `products` | Dark-store inventory catalog (`price_inr`, `mrp_inr`, `stock_qty`, `image_urls`) | `UNIQUE (warehouse_id, sku)` |
| `product_embeddings` | 768-dim `gemini-embedding-001` vectors for RAG search | HNSW cosine index (`idx_product_embeddings_hnsw`) |
| `addresses` | Customer saved addresses (`Home`, `Work`, `Other`) | `idx_addresses_user` |
| `orders` | Order lifecycle (`placed` → `packing` → `ready_for_pickup` → `picked_up` → `out_for_delivery` → `delivered`), Razorpay IDs, 4-digit `delivery_otp`, live `agent_lat`/`agent_lng` | Unique partial index on `razorpay_payment_id`; Supabase Realtime enabled |
| `order_items` | Line-item snapshots per order | `ON DELETE CASCADE` from `orders` |
| `reviews` | Product ratings (`1..5`) & comments | `UNIQUE (user_id, product_id)` |
| `wallet_transactions` | Credit/debit wallet ledger (`pending`, `completed`, `failed`) | Unique partial index on `reference_id` for `credit` |

## Database Functions (RPCs)

- **`match_products(query_embedding, match_threshold, match_count)`**: Cosine-similarity semantic product search.
- **`deduct_wallet_balance(p_user_id, p_amount)`** *(service_role only)*: Atomic balance check & deduction preventing double-spend races.
- **`credit_wallet_balance(p_user_id, p_amount)`** *(service_role only)*: Atomic wallet top-up / rollback credit.
- **`decrement_product_stock(p_product_id, p_qty)`** *(service_role only)*: Atomic stock check & decrement.
- **`increment_product_stock(p_product_id, p_qty)`** *(service_role only)*: Compensating stock restore on failed checkout.

## Applying Migrations

Run the SQL files in `supabase/migrations/` in chronological order via the **Supabase SQL Editor** (or `supabase db push`):

1. `20260101000000_init_hopp_schema.sql`
2. `20260102000000_hopp_wallet.sql`
3. `20260103000000_security_hardening.sql`
