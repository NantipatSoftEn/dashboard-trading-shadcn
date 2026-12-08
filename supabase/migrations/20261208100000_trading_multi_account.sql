-- Several MT5 accounts, added from the website.
-- The investor password is encrypted in the browser with a public key that mt5-sync makes on the PC
-- (RSA-OAEP, SHA-256). The private key never leaves the PC, so the website can write a password
-- but nobody can read it back from Supabase.

alter table trading.accounts
  add column if not exists nickname text,
  add column if not exists password_enc text,          -- base64 RSA-OAEP ciphertext, null = not set
  add column if not exists sync_enabled boolean not null default true,
  add column if not exists sync_error text,            -- last sync failure, null when the last run worked
  add column if not exists last_attempt_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

-- The PC's public key (one row). mt5-sync writes it, the website reads it to encrypt passwords.
create table if not exists trading.sync_keys (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,                            -- base64 DER SubjectPublicKeyInfo
  created_at timestamptz not null default now()
);

alter table trading.sync_keys enable row level security;

create policy "viewers read sync key" on trading.sync_keys
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert sync key" on trading.sync_keys
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update sync key" on trading.sync_keys
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

-- Deleting an account from the website also deletes its deals (on delete cascade).
create policy "viewers delete accounts" on trading.accounts
  for delete to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

grant select, insert, update on trading.sync_keys to authenticated;
grant delete on trading.accounts to authenticated;
grant all on trading.sync_keys to service_role;
