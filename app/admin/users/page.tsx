import { Card } from "@/components/ui/card";
import { RowAction } from "@/components/admin/row-action";
import { requireAdminPage } from "@/lib/server/admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { timeAgo } from "@/lib/utils";
import { deleteUserAction, setBanAction } from "../actions";
import Link from "next/link";

export const metadata = { title: "Admin · Users" };
export const dynamic = "force-dynamic";
const PER = 25;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  await requireAdminPage();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").trim().toLowerCase();
  const db = supabaseAdmin();

  // Auth users carry the email/provider/sign-in data; profiles carry the username.
  const { data } = await db.auth.admin.listUsers({ page: q ? 1 : page, perPage: q ? 1000 : PER });
  let users = data?.users ?? [];
  const ids = users.map((u) => u.id);
  const { data: profiles } = ids.length ? await db.from("profiles").select("id, username, display_name, last_seen_at").in("id", ids) : { data: [] as { id: string; username: string; display_name: string; last_seen_at: string | null }[] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  if (q) users = users.filter((u) => (u.email ?? "").toLowerCase().includes(q) || (byId.get(u.id)?.username ?? "").includes(q) || (byId.get(u.id)?.display_name ?? "").toLowerCase().includes(q));
  const hasNext = !q && (data?.users.length ?? 0) === PER;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <form className="flex gap-2">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search email or username" className="h-9 w-64 rounded-xl border border-line bg-fg/5 px-3 text-sm outline-none focus:border-accent" />
        </form>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Sign-in</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3 font-medium">Last seen</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const p = byId.get(u.id);
              const banned = Boolean((u as { banned_until?: string | null }).banned_until && new Date((u as { banned_until?: string }).banned_until!) > new Date());
              const providers = Array.from(new Set((u.identities ?? []).map((i) => i.provider))).join(", ") || "email";
              return (
                <tr key={u.id} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-3">{p?.display_name ?? "—"} <span className="text-muted">{p ? `@${p.username}` : ""}</span></td>
                  <td className="px-4 py-3">{u.email}{!u.email_confirmed_at && <span className="ml-2 text-xs text-warn">unverified</span>}{banned && <span className="ml-2 text-xs text-danger">banned</span>}</td>
                  <td className="px-4 py-3 text-muted">{providers}</td>
                  <td className="px-4 py-3 text-muted">{timeAgo(u.created_at)}</td>
                  <td className="px-4 py-3 text-muted">{p?.last_seen_at ? timeAgo(p.last_seen_at) : u.last_sign_in_at ? timeAgo(u.last_sign_in_at) : "never"}</td>
                  <td className="flex justify-end gap-2 px-4 py-3 text-right">
                    <RowAction
                      label={banned ? "Unban" : "Ban"}
                      variant={banned ? "secondary" : "danger"}
                      confirm={banned ? `Unban ${u.email}?` : `Ban ${u.email}? They won't be able to sign in.`}
                      run={setBanAction.bind(null, u.id, !banned)}
                    />
                    <RowAction label="Delete" variant="danger" confirm={`Permanently delete ${u.email} and all their data? This can't be undone.`} run={deleteUserAction.bind(null, u.id)} />
                  </td>
                </tr>
              );
            })}
            {!users.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No users found.</td></tr>}
          </tbody>
        </table>
      </Card>
      {!q && (
        <div className="flex items-center justify-between text-sm text-muted">
          {page > 1 ? <Link href={`/admin/users?page=${page - 1}`} className="hover:text-fg">← Previous</Link> : <span />}
          <span>Page {page}</span>
          {hasNext ? <Link href={`/admin/users?page=${page + 1}`} className="hover:text-fg">Next →</Link> : <span />}
        </div>
      )}
    </div>
  );
}
