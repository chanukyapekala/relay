-- Relay: projects + append-only handoffs, per-user isolation.

create extension if not exists pgcrypto;

create table public.projects (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- array_to_string is only STABLE; this wrapper is safe for text[] and lets us
-- use it in a generated column.
create function public.relay_search_doc(summary text, a text[], b text[])
returns tsvector language sql immutable parallel safe
set search_path = ''
as $$ select to_tsvector('english'::regconfig,
  summary || ' ' || coalesce(array_to_string(a, ' '), '') || ' ' || coalesce(array_to_string(b, ' '), '')) $$;

create table public.handoffs (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  source         text not null default 'unknown',  -- claude-code | claude.ai | ...
  summary        text not null check (char_length(summary) <= 20000),
  next_steps     text[] not null default '{}',
  decisions      text[] not null default '{}',
  open_questions text[] not null default '{}',
  links          text[] not null default '{}',
  git_ref        text,
  created_at     timestamptz not null default now(),
  search         tsvector generated always as (
                   public.relay_search_doc(summary, next_steps, decisions)
                 ) stored
);
create index handoffs_latest_idx on public.handoffs (user_id, project_id, created_at desc);
create index handoffs_search_idx on public.handoffs using gin (search);

-- Personal access tokens for MVP auth (Claude Code). Only the hash is stored.
create table public.api_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  label      text,
  created_at timestamptz not null default now(),
  last_used  timestamptz
);

alter table public.projects   enable row level security;
alter table public.handoffs   enable row level security;
alter table public.api_tokens enable row level security;

create policy own_projects on public.projects
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_handoffs on public.handoffs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_tokens on public.api_tokens
  for select using (user_id = auth.uid());
-- Handoffs are append-only for clients: no update policy granted.
