// Usage: node scripts/new-token.mjs <user-uuid> [label]
// Prints a new personal token (show once) and the SQL to register its hash.
import { randomBytes, createHash } from "node:crypto";
const [userId, label = "claude-code"] = process.argv.slice(2);
if (!/^[0-9a-f-]{36}$/i.test(userId ?? "")) {
  console.error("usage: node scripts/new-token.mjs <user-uuid> [label]");
  process.exit(1);
}
const token = "rly_" + randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
console.log(`TOKEN (store it now, it is not saved anywhere):\n  ${token}\n`);
console.log(`Run in the Supabase SQL editor:\n  insert into public.api_tokens (user_id, token_hash, label)\n  values ('${userId}', '${hash}', '${label.replace(/'/g, "''")}');`);
