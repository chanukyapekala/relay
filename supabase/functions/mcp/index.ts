import { createHandler } from "./handler.ts";
import { SupabaseStore } from "./store.ts";

const handler = createHandler(SupabaseStore.fromEnv());
Deno.serve(handler);
