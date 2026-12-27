alter table public.hsocrack_web_users
  add column if not exists username_lookup_hash text,
  add column if not exists email_lookup_hash text;

create index if not exists hsocrack_web_users_username_lookup_idx
  on public.hsocrack_web_users (username_lookup_hash)
  where username_lookup_hash is not null;

create index if not exists hsocrack_web_users_email_lookup_idx
  on public.hsocrack_web_users (email_lookup_hash)
  where email_lookup_hash is not null;

create or replace function public.hsocrack_upsert_web_user_payload_v2(
  p_discord_id text,
  p_encrypted_payload jsonb,
  p_username_lookup_hash text,
  p_email_lookup_hash text,
  p_expected_revision bigint
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  resulting_revision bigint;
begin
  if p_discord_id !~ '^[0-9]{15,25}$'
     or p_expected_revision < 0
     or p_encrypted_payload is null
     or (p_username_lookup_hash is not null and p_username_lookup_hash !~ '^[a-f0-9]{64}$')
     or (p_email_lookup_hash is not null and p_email_lookup_hash !~ '^[a-f0-9]{64}$') then
    raise exception 'invalid_user_payload_parameters';
  end if;

  if p_expected_revision = 0 then
    insert into public.hsocrack_web_users
      (discord_id, encrypted_payload, username_lookup_hash, email_lookup_hash, revision)
    values
      (p_discord_id, p_encrypted_payload, p_username_lookup_hash, p_email_lookup_hash, 1)
    on conflict (discord_id) do nothing
    returning revision into resulting_revision;
    return resulting_revision;
  end if;

  update public.hsocrack_web_users
     set encrypted_payload = p_encrypted_payload,
         username_lookup_hash = p_username_lookup_hash,
         email_lookup_hash = p_email_lookup_hash,
         revision = revision + 1,
         updated_at_ms = (extract(epoch from clock_timestamp()) * 1000)::bigint
   where discord_id = p_discord_id
     and revision = p_expected_revision
   returning revision into resulting_revision;

  return resulting_revision;
end;
$$;

revoke all on function public.hsocrack_upsert_web_user_payload_v2(text, jsonb, text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.hsocrack_upsert_web_user_payload_v2(text, jsonb, text, text, bigint)
  to service_role;

create table if not exists public.hsocrack_web_auth_challenges (
  challenge_id text primary key check (challenge_id ~ '^[a-f0-9]{48}$'),
  challenge_hash text not null check (challenge_hash ~ '^[a-f0-9]{64}$'),
  discord_id text not null references public.hsocrack_web_users(discord_id) on delete cascade,
  purpose text not null check (purpose in ('passkey_registration', 'passkey_authentication', 'password_totp')),
  context jsonb not null default '{}'::jsonb,
  created_at_ms bigint not null,
  expires_at_ms bigint not null,
  constraint hsocrack_web_auth_challenges_valid_window check (
    expires_at_ms > created_at_ms and expires_at_ms <= created_at_ms + 600000
  )
);

create index if not exists hsocrack_web_auth_challenges_expiry_idx
  on public.hsocrack_web_auth_challenges (expires_at_ms);

create index if not exists hsocrack_web_auth_challenges_account_idx
  on public.hsocrack_web_auth_challenges (discord_id, purpose, created_at_ms desc);

alter table public.hsocrack_web_auth_challenges enable row level security;
revoke all on table public.hsocrack_web_auth_challenges from anon, authenticated;
grant all on table public.hsocrack_web_auth_challenges to service_role;
