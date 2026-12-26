import { createHandler } from "./handler.ts";
import { SupabaseStore } from "./store.ts";

const handler = createHandler(SupabaseStore.fromEnv(), { publicUrl: Deno.env.get("SUPABASE_URL") });
Deno.serve(handler);
