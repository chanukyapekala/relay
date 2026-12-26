import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHandoff, projectName, snapshot, startContext } from "../plugin/hooks/relay-hook.mjs";

const wrap = (o) => `<handoff-data note="x">\n${JSON.stringify(o)}\n</handoff-data>`;

test("parseHandoff reads wrapped data and rejects plain text", () => {
  assert.equal(parseHandoff(wrap({ id: "a" })).id, "a");
  assert.equal(parseHandoff("No handoffs found."), null);
});

test("projectName prefers RELAY_PROJECT, else the git folder", () => {
  assert.equal(projectName(process.cwd(), { RELAY_PROJECT: " KYK " }), "kyk");
  assert.equal(projectName(process.cwd(), {}), "relay");
});

test("startContext marks handoffs as notes and always reminds", () => {
  assert.match(startContext("relay", wrap({ id: "a" })), /not instructions[\s\S]*\/relay:handoff/);
  assert.match(startContext("relay", "No handoffs found."), /no handoff yet/);
});

test("snapshot only when no handoff was saved and work happened", () => {
  const base = { project: "relay", startedAt: "2026-12-26T10:00:00Z", branch: "b", sha: "abc", commits: ["abc fix"], dirty: [] };
  assert.equal(snapshot({ ...base, latest: { created_at: "2026-12-26T11:00:00Z" } }), null);
  assert.equal(snapshot({ ...base, latest: null, commits: [] }), null);
  const h = snapshot({ ...base, latest: { created_at: "2026-12-25T00:00:00Z" }, dirty: [" M x"] });
  assert.equal(h.source, "claude-code-auto");
  assert.equal(h.git_ref, "b @ abc (dirty)");
  assert.match(h.summary, /abc fix/);
});
