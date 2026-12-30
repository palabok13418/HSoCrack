-- Discoverable passkey authentication starts without knowing the account.
-- The authenticated user is resolved from the WebAuthn userHandle at verification,
-- and the server still validates that the credential belongs to that account.
alter table public.hsocrack_web_auth_challenges
  alter column discord_id drop not null;
