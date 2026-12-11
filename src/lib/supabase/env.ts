// Tolerates common copy/paste mistakes in Vercel env vars: spaces, line breaks,
// trailing slashes, or a pasted "/rest/v1" endpoint.
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "");

export const SUPABASE_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL)
  .replace(/\/(rest|auth)\/v1\/?$/, "")
  .replace(/\/+$/, "");
export const SUPABASE_ANON_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export const SUPABASE_SERVICE_ROLE_KEY = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
