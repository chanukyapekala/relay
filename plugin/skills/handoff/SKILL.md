---
name: handoff
description: Save a Relay handoff of the current session so work can continue in claude.ai or a later Claude Code session. Use when the user says "handoff", "save a handoff", "wrap up", or is about to stop or switch devices.
argument-hint: "[project]"
---

Save a handoff with the `handoff_save` tool from the relay MCP server.

- **project**: the argument if given, else `$RELAY_PROJECT`, else the git repo's folder name, lowercased.
- **source**: `claude-code`.
- **git_ref**: `<branch> @ <short sha>` from `git rev-parse --abbrev-ref HEAD` and `git rev-parse --short HEAD`, with "(dirty)" if `git status --porcelain` shows changes.
- **summary**: 3 to 8 sentences for a reader with no context. Cover what was done, the current state (deployed? tested? pushed?) and anything half-finished.
- **next_steps**: concrete, ordered actions.
- **decisions**: choices made and why, briefly.
- **open_questions**: what's still undecided or needs the user.
- **links**: PRs, issues and URLs touched.

Keep each list item to one line. Don't include secrets, tokens or keys. After saving, reply with one line: the handoff id and project.
