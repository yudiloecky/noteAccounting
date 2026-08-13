-- ============================================
-- noteAccounting — Supabase schema
-- Jalankan seluruh file ini di Supabase SQL Editor
-- ============================================

create extension if not exists "pgcrypto";

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('pendapatan', 'pengeluaran')),
  user_name text not null,
  keterangan text,
  nominal numeric not null default 0,
  trans_datetime timestamptz not null default now(),
  created_at timestamptz default now()
);

create index if not exists idx_transactions_datetime on transactions (trans_datetime desc);

-- ============================================
-- Row Level Security — dibuka penuh (public) supaya
-- aplikasi langsung jalan tanpa sistem login.
-- Siapa pun yang punya link app & anon key bisa input/edit/hapus data.
-- Kalau nanti butuh lebih aman, tambahkan Supabase Auth.
-- ============================================

alter table transactions enable row level security;

drop policy if exists "public full access" on transactions;
create policy "public full access" on transactions for all using (true) with check (true);

-- ============================================
-- Aktifkan Realtime supaya update otomatis lintas device
-- ============================================
alter publication supabase_realtime add table transactions;
