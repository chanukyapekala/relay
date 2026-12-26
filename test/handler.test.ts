import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler, type Handoff, type Store } from "../supabase/functions/mcp/handler.ts";

class MemStore implements Store {
  rows: (Handoff & { user: string })[] = [];
  n = 0;
  async resolveToken(t: string) { return ({ good: "u1", other: "u2" } as Record<string, string>)[t] ?? null; }
  async saveHandoff(user: string, h: any) {
    const row = { git_ref: null, ...h, id: `00000000-0000-0000-0000-00000000000${++this.n}`,
      created_at: new Date(Date.now() + this.n).toISOString(), user };
    this.rows.push(row); return row;
  }
  async list(user: string, p: string | undefined, limit: number) {
    return this.rows.filter((r) => r.user === user && (!p || r.project === p)).reverse().slice(0, limit);
  }
  async latest(user: string, p?: string) { return (await this.list(user, p, 1))[0] ?? null; }
  async get(user: string, id: string) { return this.rows.find((r) => r.user === user && r.id === id) ?? null; }
  async search(user: string, q: string) { return this.rows.filter((r) => r.user === user && r.summary.includes(q)); }
  async projects(user: string) { return [...new Set(this.rows.filter((r) => r.user === user).map((r) => r.project))].map((name) => ({ name, last_handoff: null })); }
}

const store = new MemStore();
const h = createHandler(store);
let id = 0;
const rpc = (method: string, params?: unknown, token = "good") =>
  h(new Request("https://x.test/functions/v1/mcp", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  }));
const call = async (name: string, args: unknown, token?: string) => (await (await rpc("tools/call", { name, arguments: args }, token)).json()).result;

test("rejects missing/bad token with 401 + resource metadata", async () => {
  const r = await rpc("tools/list", undefined, "bad");
  assert.equal(r.status, 401);
  assert.match(r.headers.get("www-authenticate")!, /resource_metadata=/);
});

test("initialize, tools/list, prompts", async () => {
  const init = (await (await rpc("initialize", { protocolVersion: "2025-06-18" })).json()).result;
  assert.equal(init.serverInfo.name, "relay");
  const tools = (await (await rpc("tools/list")).json()).result.tools.map((t: any) => t.name);
  assert.deepEqual(tools.sort(), ["handoff_get", "handoff_latest", "handoff_list", "handoff_save", "handoff_search", "project_list"]);
  const p = (await (await rpc("prompts/get", { name: "resume", arguments: { project: "kyk" } })).json()).result;
  assert.match(p.messages[0].content.text, /handoff_latest for project "kyk"/);
});

test("notification gets 202", async () => {
  const r = await h(new Request("https://x.test/", { method: "POST", headers: { authorization: "Bearer good" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }));
  assert.equal(r.status, 202);
});

test("save then latest, isolated per user", async () => {
  const s = await call("handoff_save", { project: " KYK ", summary: "built onboarding", next_steps: ["add tests"], source: "claude-code" });
  assert.match(s.content[0].text, /project "kyk"/);
  await call("handoff_save", { project: "relay", summary: "schema done" });
  const latest = await call("handoff_latest", { project: "kyk" });
  assert.match(latest.content[0].text, /built onboarding/);
  assert.match(latest.content[0].text, /<handoff-data/);
  const other = await call("handoff_latest", {}, "other");
  assert.equal(other.content[0].text, "No handoffs found.");
});

test("validation errors are tool errors", async () => {
  assert.equal((await call("handoff_save", { project: "x" })).isError, true);
  assert.equal((await call("handoff_save", { project: "x", summary: "a".repeat(20001) })).isError, true);
  assert.equal((await call("handoff_save", { project: "x", summary: "s", next_steps: [1] })).isError, true);
});

test("unknown method/tool", async () => {
  assert.equal((await (await rpc("nope")).json()).error.code, -32601);
  assert.equal((await (await rpc("tools/call", { name: "nope" })).json()).error.code, -32602);
});

test("serves protected resource metadata and points 401 at it", async () => {
  const r = await h(new Request("https://x.test/functions/v1/mcp/.well-known/oauth-protected-resource"));
  assert.equal(r.status, 200);
  const m = await r.json();
  assert.equal(m.resource, "https://x.test/functions/v1/mcp");
  assert.deepEqual(m.authorization_servers, ["https://x.test/auth/v1"]);
  const u = await rpc("tools/list", undefined, "bad");
  assert.match(u.headers.get("www-authenticate")!, /functions\/v1\/mcp\/\.well-known\/oauth-protected-resource/);
});
