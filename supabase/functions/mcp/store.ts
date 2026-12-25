// Supabase-backed Store. Uses the service role key, so every query MUST
// filter by user_id explicitly (RLS is the second line of defence for other clients).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { type Handoff, type HandoffInput, sha256Hex, type Store } from "./handler.ts";

const COLS = "id, source, summary, next_steps, decisions, open_questions, links, git_ref, created_at, projects!inner(name)";

function toHandoff(r: any): Handoff {
  const { projects, ...rest } = r;
  return { ...rest, project: projects.name };
}

export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}

  static fromEnv(): SupabaseStore {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    return new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  }

  async resolveToken(token: string) {
    // OAuth access tokens from the Supabase Auth OAuth 2.1 server are JWTs.
    if (token.split(".").length === 3) {
      const { data, error } = await this.db.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    }
    const hash = await sha256Hex(token);
    const { data, error } = await this.db.from("api_tokens").select("id, user_id").eq("token_hash", hash).maybeSingle();
    if (error || !data) return null;
    // best effort, don't block the request on it
    this.db.from("api_tokens").update({ last_used: new Date().toISOString() }).eq("id", data.id).then(() => {});
    return data.user_id as string;
  }

  private async projectId(userId: string, name: string, create: boolean): Promise<string | null> {
    if (create) {
      const { data, error } = await this.db.from("projects")
        .upsert({ user_id: userId, name }, { onConflict: "user_id,name" }).select("id").single();
      if (error) throw error;
      return data.id;
    }
    const { data } = await this.db.from("projects").select("id").eq("user_id", userId).eq("name", name).maybeSingle();
    return data?.id ?? null;
  }

  async saveHandoff(userId: string, h: HandoffInput): Promise<Handoff> {
    const project_id = await this.projectId(userId, h.project, true);
    const { project: _p, ...fields } = h;
    const { data, error } = await this.db.from("handoffs")
      .insert({ ...fields, project_id, user_id: userId }).select(COLS).single();
    if (error) throw error;
    return toHandoff(data);
  }

  async list(userId: string, project: string | undefined, limit: number) {
    let q = this.db.from("handoffs").select(COLS).eq("user_id", userId);
    if (project) q = q.eq("projects.name", project);
    const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
    if (error) throw error;
    return data.map(toHandoff);
  }

  async latest(userId: string, project?: string) {
    return (await this.list(userId, project, 1))[0] ?? null;
  }

  async get(userId: string, id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { data } = await this.db.from("handoffs").select(COLS).eq("user_id", userId).eq("id", id).maybeSingle();
    return data ? toHandoff(data) : null;
  }

  async search(userId: string, query: string, limit: number) {
    const { data, error } = await this.db.from("handoffs").select(COLS).eq("user_id", userId)
      .textSearch("search", query, { type: "websearch", config: "english" })
      .order("created_at", { ascending: false }).limit(limit);
    if (error) throw error;
    return data.map(toHandoff);
  }

  async projects(userId: string) {
    const { data, error } = await this.db.from("projects")
      .select("name, handoffs(created_at)").eq("user_id", userId)
      .order("created_at", { referencedTable: "handoffs", ascending: false })
      .limit(1, { referencedTable: "handoffs" });
    if (error) throw error;
    return data.map((p: any) => ({ name: p.name, last_handoff: p.handoffs[0]?.created_at ?? null }));
  }
}
