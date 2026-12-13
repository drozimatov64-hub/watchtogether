import type { Metadata } from "next";
import Link from "next/link";
import { DoorOpen, Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { JoinDialog } from "@/components/rooms/join-dialog";
import { RoomCard } from "@/components/rooms/room-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/server/auth";
import { getMyRooms, getPublicRooms } from "@/lib/server/queries";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Rooms" };
export const dynamic = "force-dynamic";

export default async function RoomsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const t = await getT();
  const user = await requireUser();
  const { q } = await searchParams;
  const query = (q ?? "").slice(0, 60);
  const [mine, pub] = await Promise.all([getMyRooms(user.id), getPublicRooms({ q: query })]);
  const mineIds = new Set(mine.map((r) => r.id));
  const discover = pub.filter((r) => !mineIds.has(r.id));

  return (
    <>
      <PageHeader
        title={t("Rooms")}
        description={t("Your rooms and public watch parties happening now.")}
        actions={
          <>
            <JoinDialog />
            <Link href="/rooms/create" className={buttonVariants()}>
              <Plus className="h-4 w-4" /> {t("Create room")}
            </Link>
          </>
        }
      />

      <section aria-labelledby="mine" className="mb-10">
        <h2 id="mine" className="mb-4 text-[15px] font-semibold">
          {t("Your rooms")}
        </h2>
        {mine.length === 0 ? (
          <EmptyState icon={DoorOpen} title={t("You're not in any rooms")} description={t("Create one or join a public room below.")} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((r) => (
              <RoomCard key={r.id} room={r} href={`/room/${r.id}`} cta="Resume" />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="discover">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="discover" className="text-[15px] font-semibold">
            {t("Discover public rooms")}
          </h2>
          <form role="search" className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              name="q"
              defaultValue={query}
              placeholder={t("Search rooms")}
              aria-label={t("Search public rooms")}
              className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm placeholder:text-muted/60 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
            />
          </form>
        </div>
        {discover.length === 0 ? (
          <EmptyState icon={Search} title={query ? "No rooms match your search" : "No public rooms right now"} description={t("Be the first. Create a public room and others can join.")} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {discover.map((r) => (
              <RoomCard key={r.id} room={r} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
