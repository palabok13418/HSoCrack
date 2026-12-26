create table if not exists public.hsocrack_web_users (
  discord_id text primary key check (discord_id ~ '^[0-9]{15,25}$'),
  encrypted_payload jsonb not null,
  created_at_ms bigint not null default ((extract(epoch from clock_timestamp()) * 1000)::bigint),
  updated_at_ms bigint not null default ((extract(epoch from clock_timestamp()) * 1000)::bigint)
);

create table if not exists public.hsocrack_web_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  discord_id text not null references public.hsocrack_web_users(discord_id) on delete cascade,
  created_at_ms bigint not null,
  last_seen_at_ms bigint not null,
  expires_at_ms bigint not null,
  constraint hsocrack_web_sessions_valid_window check (expires_at_ms > created_at_ms)
);

create index if not exists hsocrack_web_sessions_account_activity_idx
  on public.hsocrack_web_sessions (discord_id, last_seen_at_ms asc);

create index if not exists hsocrack_web_sessions_expiry_idx
  on public.hsocrack_web_sessions (expires_at_ms);

create table if not exists public.hsocrack_web_access_bans (
  ban_type text not null check (ban_type in ('ip', 'device')),
  value_hash text not null check (value_hash ~ '^[a-f0-9]{64}$'),
  discord_id text not null default '',
  reason text not null default 'access_not_granted',
  created_at_ms bigint not null,
  primary key (ban_type, value_hash)
);

create index if not exists hsocrack_web_access_bans_created_idx
  on public.hsocrack_web_access_bans (created_at_ms desc);

alter table public.hsocrack_web_users enable row level security;
alter table public.hsocrack_web_sessions enable row level security;
alter table public.hsocrack_web_access_bans enable row level security;

revoke all on table public.hsocrack_web_users from anon, authenticated;
revoke all on table public.hsocrack_web_sessions from anon, authenticated;
revoke all on table public.hsocrack_web_access_bans from anon, authenticated;
grant all on table public.hsocrack_web_users to service_role;
grant all on table public.hsocrack_web_sessions to service_role;
grant all on table public.hsocrack_web_access_bans to service_role;
