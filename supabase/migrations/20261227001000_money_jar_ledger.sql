create table if not exists public.hsocrack_money_jar_challenges (
  challenge_id text primary key check (challenge_id ~ '^[a-f0-9]{48}$'),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  generator_discord_id text not null references public.hsocrack_web_users(discord_id) on delete cascade,
  generator_username text not null check (length(generator_username) between 1 and 64),
  generator_display_name text not null check (length(generator_display_name) between 1 and 96),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 9007199254740991),
  created_at_ms bigint not null,
  expires_at_ms bigint not null,
  constraint hsocrack_money_jar_challenges_valid_window check (
    expires_at_ms > created_at_ms and expires_at_ms <= created_at_ms + 300000
  )
);

create index if not exists hsocrack_money_jar_challenges_expiry_idx
  on public.hsocrack_money_jar_challenges (expires_at_ms);
create index if not exists hsocrack_money_jar_challenges_generator_idx
  on public.hsocrack_money_jar_challenges (generator_discord_id, created_at_ms desc);

create table if not exists public.hsocrack_money_jar_entries (
  entry_id uuid primary key default gen_random_uuid(),
  challenge_id text not null unique,
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 9007199254740991),
  generator_discord_id text not null references public.hsocrack_web_users(discord_id),
  generator_username text not null,
  generator_display_name text not null,
  verified_by_discord_id text not null references public.hsocrack_web_users(discord_id),
  verified_by_username text not null,
  verified_by_display_name text not null,
  created_at_ms bigint not null
);

create index if not exists hsocrack_money_jar_entries_created_idx
  on public.hsocrack_money_jar_entries (created_at_ms desc, entry_id desc);

alter table public.hsocrack_money_jar_challenges enable row level security;
alter table public.hsocrack_money_jar_entries enable row level security;
revoke all on table public.hsocrack_money_jar_challenges from public, anon, authenticated;
revoke all on table public.hsocrack_money_jar_entries from public, anon, authenticated;
grant all on table public.hsocrack_money_jar_challenges to service_role;
grant all on table public.hsocrack_money_jar_entries to service_role;

create or replace function public.hsocrack_approve_money_jar_challenge(
  p_token_hash text,
  p_approver_discord_id text,
  p_approver_username text,
  p_approver_display_name text,
  p_now_ms bigint
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  challenge_row public.hsocrack_money_jar_challenges%rowtype;
  inserted_row public.hsocrack_money_jar_entries%rowtype;
begin
  if p_token_hash !~ '^[a-f0-9]{64}$'
     or p_approver_discord_id !~ '^[0-9]{15,25}$'
     or length(p_approver_username) not between 1 and 64
     or length(p_approver_display_name) not between 1 and 96
     or p_now_ms <= 0 then
    raise exception 'invalid_money_jar_approval_parameters';
  end if;
  select * into challenge_row
    from public.hsocrack_money_jar_challenges
   where token_hash = p_token_hash and expires_at_ms > p_now_ms
   for update;
  if not found then
    raise exception 'money_jar_challenge_invalid_or_expired';
  end if;
  if challenge_row.generator_discord_id = p_approver_discord_id then
    raise exception 'money_jar_self_approval_not_allowed';
  end if;
  delete from public.hsocrack_money_jar_challenges
   where challenge_id = challenge_row.challenge_id;
  insert into public.hsocrack_money_jar_entries (
    challenge_id, amount_cents, generator_discord_id, generator_username,
    generator_display_name, verified_by_discord_id, verified_by_username,
    verified_by_display_name, created_at_ms
  ) values (
    challenge_row.challenge_id, challenge_row.amount_cents,
    challenge_row.generator_discord_id, challenge_row.generator_username,
    challenge_row.generator_display_name, p_approver_discord_id,
    p_approver_username, p_approver_display_name, p_now_ms
  ) returning * into inserted_row;
  return jsonb_build_object(
    'entry_id', inserted_row.entry_id,
    'amount_cents', inserted_row.amount_cents,
    'generator_username', inserted_row.generator_username,
    'generator_display_name', inserted_row.generator_display_name,
    'verified_by_username', inserted_row.verified_by_username,
    'verified_by_display_name', inserted_row.verified_by_display_name,
    'created_at_ms', inserted_row.created_at_ms
  );
end;
$$;

revoke all on function public.hsocrack_approve_money_jar_challenge(text, text, text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.hsocrack_approve_money_jar_challenge(text, text, text, text, bigint)
  to service_role;

create or replace function public.hsocrack_get_money_jar_summary()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'balance_cents', coalesce((select sum(amount_cents)::bigint from public.hsocrack_money_jar_entries), 0),
    'entry_count', (select count(*)::bigint from public.hsocrack_money_jar_entries),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'entry_id', entry_id,
        'amount_cents', amount_cents,
        'generator_username', generator_username,
        'generator_display_name', generator_display_name,
        'verified_by_username', verified_by_username,
        'verified_by_display_name', verified_by_display_name,
        'created_at_ms', created_at_ms
      ) order by created_at_ms desc, entry_id desc)
      from (
        select * from public.hsocrack_money_jar_entries
        order by created_at_ms desc, entry_id desc
        limit 100
      ) recent_entries
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.hsocrack_get_money_jar_summary()
  from public, anon, authenticated;
grant execute on function public.hsocrack_get_money_jar_summary() to service_role;
