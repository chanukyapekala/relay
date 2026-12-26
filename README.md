# Relay

Hand off work between **Claude Code** and **claude.ai** through one MCP server.
Save a handoff in one app and resume it in the other.

- Supabase Edge Function (`supabase/functions/mcp`): MCP over Streamable HTTP, no dependencies in the protocol layer
- Postgres: `projects`, append-only `handoffs`, `api_tokens`, with row level security
- Tools: `handoff_save`, `handoff_latest`, `handoff_list`, `handoff_get`, `handoff_search`, `project_list`
- Prompts: `handoff`, `resume`

## Deploy (MVP, personal token auth)

```bash
brew install supabase/tap/supabase
supabase login
supabase link --project-ref <your-ref>
supabase db push
supabase functions deploy mcp --no-verify-jwt
```

1. Create your user: Supabase dashboard → Authentication → Add user. Copy its UUID.
2. `npm run token -- <user-uuid>`, then run the printed SQL in the SQL editor.
3. Connect Claude Code:
   ```bash
   claude mcp add --transport http relay https://<ref>.supabase.co/functions/v1/mcp \
     --header "Authorization: Bearer rly_..."
   ```

claude.ai support (OAuth) comes in M2.

## Test

```bash
npm test   # Node >= 23
```

## Claude Code plugin

```
/plugin install relay --marketplace chanukyapekala/relay
```

Set `RELAY_TOKEN` (personal token from `npm run token`) in your shell. Optional: `RELAY_PROJECT` to override the project name (default: the repo's folder name).

- `/relay:handoff` saves a handoff, and `/relay:resume` loads the latest one.
- At session start, the latest handoff for the project is added as context.
- At session end, if no handoff was saved and there are commits or uncommitted changes, a git snapshot is saved.

For claude.ai, see `templates/claude-ai-project-instructions.md`.
