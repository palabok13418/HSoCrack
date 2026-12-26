create or replace function public.hsocrack_create_web_session(
  p_token_hash text,
  p_discord_id text,
  p_now_ms bigint,
  p_expires_at_ms bigint
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_token_hash !~ '^[a-f0-9]{64}$' or p_discord_id !~ '^[0-9]{15,25}$'
     or p_expires_at_ms <= p_now_ms then
    raise exception 'invalid_session_parameters';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_discord_id, 0));

  delete from public.hsocrack_web_sessions
   where discord_id = p_discord_id
     and (expires_at_ms <= p_now_ms or p_now_ms - last_seen_at_ms > 43200000);

  delete from public.hsocrack_web_sessions
   where token_hash in (
     select token_hash
       from public.hsocrack_web_sessions
      where discord_id = p_discord_id
      order by last_seen_at_ms desc, created_at_ms desc
      offset 7
   );

  insert into public.hsocrack_web_sessions
    (token_hash, discord_id, created_at_ms, last_seen_at_ms, expires_at_ms)
  values
    (p_token_hash, p_discord_id, p_now_ms, p_now_ms, p_expires_at_ms);
end;
$$;

revoke all on function public.hsocrack_create_web_session(text, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.hsocrack_create_web_session(text, text, bigint, bigint) to service_role;