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
export const CLIP_URL_TTL = 12 * 60 * 60;
/**
 * A link is reused for this long, so the same clip keeps the same address and phones can play it
 * from their cache on the next visit instead of downloading it again. Every link handed out still
 * has at least 6 hours left.
 */
const REUSE_MS = 6 * 60 * 60 * 1000;

/** The preview image saved next to each video (see migration 0009). */
export const posterPathFor = (videoPath: string) => `${videoPath}.poster.jpg`;
/** The small quick-start copy saved next to each video (see src/lib/fastVideo.ts). */
export const fastPathFor = (videoPath: string) => `${videoPath}.fast.mp4`;

const signed = new Map<string, { url: string; madeAt: number }>();

/** Signed links for exact storage paths. Paths that don't exist are left out. */
export async function signClipUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const now = Date.now();
  const need: string[] = [];
  for (const p of new Set(paths)) {
    const hit = signed.get(p);
    if (hit && now - hit.madeAt < REUSE_MS) out[p] = hit.url;
    else need.push(p);
  }
  if (need.length === 0) return out;
  const { data } = await serviceClient().storage.from("clips").createSignedUrls(need, CLIP_URL_TTL);
  if (signed.size > 5000) for (const [k, v] of signed) if (now - v.madeAt >= REUSE_MS) signed.delete(k);
  data?.forEach((d) => {
    if (d.path && d.signedUrl && !d.error) {
      out[d.path] = d.signedUrl;
      signed.set(d.path, { url: d.signedUrl, madeAt: now });
    }
  });
  return out;
}

/**
 * Video and preview links for clips, keyed by VIDEO path, in one storage call. The video link is
 * the quick-start copy when it has been made, otherwise the original upload.
 */
export async function signClipMedia(videoPaths: string[]): Promise<{ videos: Record<string, string>; posters: Record<string, string> }> {
  const all = await signClipUrls(videoPaths.flatMap((v) => [fastPathFor(v), v, posterPathFor(v)]));
  const videos: Record<string, string> = {};
  const posters: Record<string, string> = {};
  for (const v of videoPaths) {
    const video = all[fastPathFor(v)] ?? all[v];
    if (video) videos[v] = video;
    if (all[posterPathFor(v)]) posters[v] = all[posterPathFor(v)];
  }
  return { videos, posters };
}

/** Signed preview-image links keyed by VIDEO path. Clips posted before previews existed have none. */
export async function signPosterUrls(videoPaths: string[]): Promise<Record<string, string>> {
  return (await signClipMedia(videoPaths)).posters;
}

/** Permanently deletes a user: their clip files, then the auth user (DB rows cascade). */
export async function deleteAccount(userId: string) {
  const admin = serviceClient();
  const bucket = admin.storage.from("clips");
  // Clips, previews and quick-start copies live in the user's folder; highlight reels in /reels.
  for (const folder of [`${userId}/reels`, userId]) {
    for (;;) {
      const { data } = await bucket.list(folder, { limit: 100 });
      const files = (data ?? []).filter((f) => f.id); // folders have no id
      if (!files.length) break;
      await bucket.remove(files.map((f) => `${folder}/${f.name}`));
      if (files.length < 100) break;
    }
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

