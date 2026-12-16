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

/** How long a signed clip link works. Players also refresh an expired link on their own. */
export const CLIP_URL_TTL = 6 * 60 * 60;

/** The preview image saved next to each video (see migration 0009). */
export const posterPathFor = (videoPath: string) => `${videoPath}.poster.jpg`;

export async function signClipUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await serviceClient().storage.from("clips").createSignedUrls(paths, CLIP_URL_TTL);
  const out: Record<string, string> = {};
  data?.forEach((d) => {
    if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
  });
  return out;
}

/** Signed preview-image links keyed by VIDEO path. Clips posted before previews existed have none. */
export async function signPosterUrls(videoPaths: string[]): Promise<Record<string, string>> {
  const byPoster = await signClipUrls(videoPaths.map(posterPathFor));
  const out: Record<string, string> = {};
  for (const v of videoPaths) {
    const u = byPoster[posterPathFor(v)];
    if (u) out[v] = u;
  }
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

/** The signed-in user, as far as pages need to know. */
export type SessionUser = { id: string; email?: string };

/**
 * Cached per request, so the layout and page share one lookup. getClaims() verifies the token's
 * signature and expiry locally against Supabase's cached public keys (Supabase's recommended
 * server check), instead of a round trip to Supabase on every page. The database also checks the
 * token on every query (RLS), and bans come from the profiles table, so they apply immediately.
 */
/** Who's signed in (no profile). Fast: checked locally. Pages can start other queries right after this. */
export const getSessionUser = cache(async function getSessionUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const user: SessionUser | null = claims?.sub ? { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined } : null;
  return { supabase, user };
});

export const getSessionProfile = cache(async function getSessionProfile() {
  const { supabase, user } = await getSessionUser();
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
  // migration 0012 (undefined before it runs)
  college_verified?: boolean;
  college_school?: string | null;
  college_division?: "D1" | "D2" | "D3" | "NAIA" | "JUCO" | null;
  college_staff_url?: string | null;
  terms_accepted_at: string | null;
};

