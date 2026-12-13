import { Card } from "@/components/ui/card";
import { RowAction } from "@/components/admin/row-action";
import { requireAdminPage } from "@/lib/server/admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { timeAgo } from "@/lib/utils";
import { endRoomAction } from "../actions";

export const metadata = { title: "Admin · Rooms" };
export const dynamic = "force-dynamic";

export default async function AdminRooms() {
  await requireAdminPage();
  const db = supabaseAdmin();
  const { data: rooms } = await db.from("rooms").select("id, name, code, status, is_private, has_password, participant_count, host_id, created_at").order("created_at", { ascending: false }).limit(100);
  const hostIds = Array.from(new Set((rooms ?? []).map((r) => r.host_id)));
  const { data: hosts } = hostIds.length ? await db.from("profiles").select("id, username").in("id", hostIds) : { data: [] as { id: string; username: string }[] };
  const host = new Map((hosts ?? []).map((h) => [h.id, h.username]));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Rooms</h1>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-medium">Room</th>
              <th className="px-4 py-3 font-medium">Host</th>
              <th className="px-4 py-3 font-medium">Access</th>
              <th className="px-4 py-3 font-medium">In room</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {(rooms ?? []).map((r) => (
              <tr key={r.id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-3">{r.name} <span className="font-mono text-xs text-muted">{r.code}</span></td>
                <td className="px-4 py-3 text-muted">@{host.get(r.host_id) ?? "?"}</td>
                <td className="px-4 py-3 text-muted">{r.is_private ? "private" : "public"}{r.has_password ? " · password" : ""}</td>
                <td className="px-4 py-3 tabular-nums">{r.participant_count}</td>
                <td className="px-4 py-3 text-muted">{timeAgo(r.created_at)}</td>
                <td className="px-4 py-3">{r.status === "active" ? <span className="text-success">active</span> : <span className="text-muted">ended</span>}</td>
                <td className="px-4 py-3 text-right">
                  {r.status === "active" && <RowAction label="End" variant="danger" confirm={`End room "${r.name}" for everyone?`} run={endRoomAction.bind(null, r.id)} />}
                </td>
              </tr>
            ))}
            {!rooms?.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No rooms yet.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
