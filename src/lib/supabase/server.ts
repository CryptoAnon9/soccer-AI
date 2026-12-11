import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

/** Supabase client acting as the signed-in user (RLS enforced), from browser cookies. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // called from a Server Component; the proxy refreshes the session instead
          }
        },
      },
    },
  );
}

/**
 * For API routes called by both the website (cookies) and the mobile app
 * (Authorization: Bearer <supabase access token>). RLS is enforced either way.
 */
export async function clientForRequest(req: Request): Promise<{ supabase: SupabaseClient; user: User | null }> {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7);
    const supabase = createPlainClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data } = await supabase.auth.getUser(token);
    return { supabase, user: data.user };
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

/**
 * Service-role client. ONLY for: signing video URLs for posts an RLS-scoped query
 * already returned, and deleting a user's own account + files. Never for general reads/writes.
 */
export function serviceClient() {
  return createPlainClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}

export async function signClipUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await serviceClient().storage.from("clips").createSignedUrls(paths, 60 * 60);
  const out: Record<string, string> = {};
  data?.forEach((d) => {
    if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  });
  return out;
}

/** Permanently deletes a user: their clip files, then the auth user (DB rows cascade). */
export async function deleteAccount(userId: string) {
  const admin = serviceClient();
  const bucket = admin.storage.from("clips");
  for (;;) {
    const { data } = await bucket.list(userId, { limit: 100 });
    if (!data?.length) break;
    await bucket.remove(data.map((f) => `${userId}/${f.name}`));
    if (data.length < 100) break;
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(error.message);
}

/** Cached per request, so the layout and page share one lookup. */
export const getSessionProfile = cache(async function getSessionProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return { supabase, user, profile: profile as Profile | null };
});

export type Profile = {
  id: string;
  role: "parent" | "player" | "coach";
  display_name: string;
  town: string | null;
  is_admin: boolean;
  coach_verified: boolean;
  banned: boolean;
  terms_accepted_at: string | null;
};

