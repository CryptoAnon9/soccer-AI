import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// keep the session fresh only while the app is in the foreground
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");

/** Calls the website's API routes with the user's token. */
export async function api<T>(path: string, body: unknown): Promise<T & { error?: string }> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify(body),
  });
  try {
    return await res.json();
  } catch {
    return { error: `Server error (${res.status})` } as T & { error?: string };
  }
}

export function friendlyError(e: { message?: string; code?: string } | null | undefined, fallback = "Something went wrong.") {
  if (!e) return fallback;
  if (e.code === "P0001" && e.message) return e.message; // content filter message
  return fallback;
}

/** GET from the website's API, signed in as the current user. */
export async function apiGet<T>(path: string): Promise<T | null> {
  const { data } = await supabase.auth.getSession();
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` } });
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
