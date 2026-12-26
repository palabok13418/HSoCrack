alter table public.hsocrack_web_users
  add column if not exists revision bigint not null default 1;

create or replace function public.hsocrack_upsert_web_user_payload(
  p_discord_id text,
  p_encrypted_payload jsonb,
  p_expected_revision bigint
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  resulting_revision bigint;
begin
  if p_discord_id !~ '^[0-9]{15,25}$' or p_expected_revision < 0
     or p_encrypted_payload is null then
    raise exception 'invalid_user_payload_parameters';
  end if;

  if p_expected_revision = 0 then
    insert into public.hsocrack_web_users (discord_id, encrypted_payload, revision)
    values (p_discord_id, p_encrypted_payload, 1)
    on conflict (discord_id) do nothing
    returning revision into resulting_revision;
    return resulting_revision;
  end if;

  update public.hsocrack_web_users
     set encrypted_payload = p_encrypted_payload,
         revision = revision + 1,
         updated_at_ms = (extract(epoch from clock_timestamp()) * 1000)::bigint
   where discord_id = p_discord_id
     and revision = p_expected_revision
   returning revision into resulting_revision;

  return resulting_revision;
end;
$$;

revoke all on function public.hsocrack_upsert_web_user_payload(text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.hsocrack_upsert_web_user_payload(text, jsonb, bigint) to service_role;