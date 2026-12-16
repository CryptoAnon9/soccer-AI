import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { prefetchFeed } from "./clips";
import { supabase } from "./supabase";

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
  college_division?: string | null;
};

type AuthState = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
};

const Ctx = createContext<AuthState>({ ready: false, session: null, profile: null, refreshProfile: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) return setProfile(null);
    const { data } = await supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
    setProfile((data as Profile) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      prefetchFeed(data.session?.user.id ?? null); // clips load alongside the profile, not after it
      await loadProfile(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      loadProfile(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  return (
    <Ctx.Provider value={{ ready, session, profile, refreshProfile: () => loadProfile(session) }}>{children}</Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
