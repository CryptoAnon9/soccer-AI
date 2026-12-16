import * as WebBrowser from "expo-web-browser";
import { ArrowUpRight, CalendarDays, Globe, MapPin, RefreshCw } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Button, Muted, Notice, Panel, Press, s } from "@/components/ui";
import { colors, fonts } from "@/lib/constants";
import { api, apiGet } from "@/lib/supabase";

type Find = {
  key: string; kind: "tryout" | "guest" | "roster" | "other"; title: string; club: string; age_group?: string; when?: string; where?: string;
  summary: string; url: string; domain: string; source: "club site" | "league site" | "facebook" | "instagram" | "other";
};
type Result = { finds?: Find[]; note?: string; error?: string };
type Saved = { status: "running" | "done" | "error" | "none"; result?: Result };
export type FindParams = { kind: string; birth_year: number; gender: string; level: string; town: string };

const KIND: Record<Find["kind"], string> = { tryout: "Tryout", guest: "Guest player", roster: "Roster spot", other: "Opportunity" };
const SOURCE: Record<Find["source"], string> = { "club site": "Club site", "league site": "League site", facebook: "Facebook", instagram: "Instagram", other: "Web" };
const LOOKING: Record<string, string> = { tryout: "tryouts", guest: "guest-player calls", roster: "open roster spots", any: "tryouts, guest play and open spots" };

// Results stay while you use other tabs, and searches keep running in the background.
const cache = new Map<string, { status: "running" | "done" | "error"; result?: Result }>();
const listeners = new Set<() => void>();
const set = (k: string, v: { status: "running" | "done" | "error"; result?: Result }) => { cache.set(k, v); listeners.forEach((f) => f()); };

/** "Around the web": tryouts, guest-player calls and open spots on club sites, league pages and public social posts. */
export default function WebFinds({ params, autoStart }: { params: FindParams; autoStart: boolean }) {
  const kind = params.kind || "any";
  const q = new URLSearchParams({ kind, town: params.town.trim(), ...(params.birth_year ? { birth_year: String(params.birth_year) } : {}), ...(params.gender ? { gender: params.gender } : {}), ...(params.level ? { level: params.level } : {}) }).toString();
  const [, rerender] = useState(0);
  useEffect(() => { const f = () => rerender((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  const job = cache.get(q);

  const start = useCallback(() => {
    if (cache.get(q)?.status === "running") return;
    set(q, { status: "running" });
    api<Result>("/api/find", { kind, town: params.town.trim(), birth_year: params.birth_year || undefined, gender: params.gender || undefined, level: params.level || undefined })
      .then((r) => set(q, { status: r.error ? "error" : "done", result: r }));
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!params.town.trim() || cache.has(q)) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async (first: boolean) => {
      const saved = await apiGet<Saved>(`/api/find?${q}`);
      if (!alive || (cache.has(q) && cache.get(q)!.status !== "running")) return;
      if (saved?.status === "done" || saved?.status === "error") return set(q, { status: saved.status, result: saved.result });
      if (saved?.status === "running") { set(q, { status: "running" }); timer = setTimeout(() => check(false), 3000); return; }
      if (first && autoStart) start();
    };
    check(true);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Globe size={18} color={colors.ink} />
      <Text style={[s.bold, { fontSize: 18 }]}>Around the web</Text>
    </View>
  );

  if (!params.town.trim()) {
    return (
      <Panel style={{ padding: 16, gap: 6 }}>
        {title}
        <Muted>Add a town and we&apos;ll also search club sites, league pages and public Facebook and Instagram posts for {LOOKING[kind]} nearby.</Muted>
      </Panel>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          {title}
          <Muted style={{ fontSize: 13 }}>{LOOKING[kind][0].toUpperCase() + LOOKING[kind].slice(1)} near {params.town.trim()} from club sites, league pages and public social posts.</Muted>
        </View>
        {job && job.status !== "running" && (
          <Press onPress={start} hitSlop={8} accessibilityLabel="Search again" style={{ padding: 4 }}><RefreshCw size={18} color={colors.inkSoft} /></Press>
        )}
      </View>
      {!job && <Button title={`Search the web near ${params.town.trim()}`} onPress={start} />}
      {job?.status === "running" && (
        <Panel style={{ padding: 16, gap: 8, flexDirection: "row", alignItems: "center" }}>
          <ActivityIndicator color={colors.ink} />
          <Muted style={{ flex: 1 }}>Searching club sites and social posts. About 20–40 seconds; you can switch tabs.</Muted>
        </Panel>
      )}
      {job?.result?.error && <Notice tone="red">{job.result.error}</Notice>}
      {job?.result?.note && <Notice>{job.result.note}</Notice>}
      {!!job?.result?.finds?.length && (
        <Panel>
          {job.result.finds.map((f, i) => (
            <Press key={f.key} onPress={() => WebBrowser.openBrowserAsync(f.url)} accessibilityRole="link"
              style={[{ padding: 14, gap: 4, flexDirection: "row" }, i > 0 && s.row]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: colors.inkSoft }}>{KIND[f.kind]} · {SOURCE[f.source]} · {f.domain}</Text>
                <Text style={[s.bold, { fontSize: 16 }]}>{f.title}</Text>
                {(f.club || f.age_group) ? <Muted style={{ fontSize: 14 }}>{[f.club, f.age_group].filter(Boolean).join(" · ")}</Muted> : null}
                {f.when ? <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><CalendarDays size={14} color={colors.ink} /><Text style={s.body}>{f.when}</Text></View> : null}
                {f.where ? <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><MapPin size={14} color={colors.ink} /><Text style={s.body}>{f.where}</Text></View> : null}
                {f.summary ? <Text style={[s.body, { fontSize: 14 }]}>{f.summary}</Text> : null}
              </View>
              <ArrowUpRight size={18} color={colors.inkSoft} />
            </Press>
          ))}
        </Panel>
      )}
    </View>
  );
}
