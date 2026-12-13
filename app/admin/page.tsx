import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdminPage } from "@/lib/server/admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  await requireAdminPage();
  const db = supabaseAdmin();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);
  const head = { count: "exact" as const, head: true };
  const since14 = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
  const [users, newDay, newWeek, rooms, activeRooms, messages, online, recent, liveRooms, signups, roomsMade, auditLog] = await Promise.all([
    count(db.from("profiles").select("id", head)),
    count(db.from("profiles").select("id", head).gte("created_at", dayAgo)),
    count(db.from("profiles").select("id", head).gte("created_at", weekAgo)),
    count(db.from("rooms").select("id", head)),
    count(db.from("rooms").select("id", head).eq("status", "active")),
    count(db.from("room_messages").select("id", head)),
    count(db.from("profiles").select("id", head).gte("last_seen_at", new Date(Date.now() - 5 * 60_000).toISOString())),
    db.from("profiles").select("id, username, display_name, created_at").order("created_at", { ascending: false }).limit(8),
    db.from("rooms").select("id, name, code, participant_count, is_private, created_at").eq("status", "active").order("created_at", { ascending: false }).limit(8),
    db.from("profiles").select("created_at").gte("created_at", since14),
    db.from("rooms").select("created_at").gte("created_at", since14),
    db.from("admin_audit_log").select("id, admin_email, action, target, created_at").order("created_at", { ascending: false }).limit(10),
  ]);
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10));
  const tally = (rows: { created_at: string }[] | null) => days.map((d) => (rows ?? []).filter((r) => r.created_at.slice(0, 10) === d).length);
  const series: [string, number[]][] = [["New users per day", tally(signups.data)], ["Rooms created per day", tally(roomsMade.data)]];

  const stats: [string, number, string?][] = [
    ["Users", users, `${newDay} today · ${newWeek} this week`],
    ["Online now", online, "seen in the last 5 min"],
    ["Active rooms", activeRooms, `${rooms} created in total`],
    ["Chat messages", messages],
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value, hint]) => (
          <Card key={label}>
            <CardContent>
              <p className="text-sm text-muted">{label}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{value.toLocaleString()}</p>
              {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {series.map(([title, vals]) => {
          const max = Math.max(1, ...vals);
          return (
            <Card key={title}>
              <CardHeader><CardTitle>{title}</CardTitle><span className="text-xs text-muted">last 14 days · {vals.reduce((a, b) => a + b, 0)} total</span></CardHeader>
              <CardContent>
                <div className="flex h-28 items-end gap-1.5" role="img" aria-label={`${title}: ${vals.join(", ")}`}>
                  {vals.map((v, i) => (
                    <div key={days[i]} className="group relative flex h-full flex-1 items-end" title={`${days[i]}: ${v}`}>
                      <div className="w-full rounded-t-md bg-accent/70 transition-colors group-hover:bg-accent" style={{ height: `${Math.max(v ? 8 : 2, (v / max) * 100)}%` }} />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-muted"><span>{days[0].slice(5)}</span><span>max {max}</span><span>{days[13].slice(5)}</span></div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Newest users</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {(recent.data ?? []).map((u) => (
              <div key={u.id} className="flex items-center justify-between text-sm">
                <span className="truncate">{u.display_name} <span className="text-muted">@{u.username}</span></span>
                <span className="shrink-0 text-xs text-muted">{timeAgo(u.created_at)}</span>
              </div>
            ))}
            {!recent.data?.length && <p className="text-sm text-muted">No users yet.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Active rooms</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {(liveRooms.data ?? []).map((r) => (
              <div key={r.id} className="flex items-center justify-between text-sm">
                <span className="truncate">{r.name} <span className="text-muted">{r.is_private ? "private" : "public"}</span></span>
                <span className="shrink-0 text-xs text-muted">{r.participant_count} in room</span>
              </div>
            ))}
            {!liveRooms.data?.length && <p className="text-sm text-muted">No active rooms.</p>}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Admin activity</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {(auditLog.data ?? []).map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate"><span className="font-medium">{a.action.replace("_", " ")}</span> <span className="font-mono text-xs text-muted">{a.target}</span></span>
              <span className="shrink-0 text-xs text-muted">{a.admin_email} · {timeAgo(a.created_at)}</span>
            </div>
          ))}
          {!auditLog.data?.length && <p className="text-sm text-muted">No admin actions yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
