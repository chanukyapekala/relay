-- New Supabase projects don't auto-grant on public tables.
-- The Edge Function uses service_role and filters by user_id itself.
grant usage on schema public to service_role, authenticated;
grant select, insert, update, delete on public.projects, public.handoffs, public.api_tokens to service_role;
-- Signed-in clients (future web UI): read/write own rows via RLS, handoffs append-only.
grant select, insert on public.projects, public.handoffs to authenticated;
grant select on public.api_tokens to authenticated;
grant execute on function public.relay_search_doc(text, text[], text[]) to service_role, authenticated;
