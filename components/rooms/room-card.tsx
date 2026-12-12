import Link from "next/link";
import { Lock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface RoomCardData {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  cover_url?: string | null;
  is_private: boolean;
  has_password: boolean;
  is_locked: boolean;
  max_participants: number;
  participant_count: number;
  status?: string;
  hostName?: string;
}

const GRADIENTS = ["from-[#2a1b4d] to-[#120d24]", "from-[#1b2a4d] to-[#0d1424]", "from-[#3b1b4d] to-[#1b0d24]", "from-[#1b4d3b] to-[#0d2418]"];

export function RoomCard({ room, href, cta = "Join", className }: { room: RoomCardData; href?: string; cta?: string; className?: string }) {
  const g = GRADIENTS[room.code.charCodeAt(0) % GRADIENTS.length];
  const full = room.participant_count >= room.max_participants;
  return (
    <Link
      href={href ?? `/join/${room.code}`}
      className={cn("group block overflow-hidden rounded-2xl border border-line bg-card transition-all hover:-translate-y-0.5 hover:border-[#3f3f46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent", className)}
    >
      <div className={cn("relative aspect-[16/8] bg-gradient-to-br", g)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {room.cover_url && <img src={room.cover_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {room.is_private && <Badge>Private</Badge>}
          {room.has_password && (
            <Badge>
              <Lock className="h-3 w-3" aria-hidden /> Password
            </Badge>
          )}
          {room.is_locked && <Badge variant="warn">Locked</Badge>}
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-1 text-[15px] font-semibold">{room.name}</h3>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted" title="Watching now">
            <Users className="h-3.5 w-3.5" aria-hidden />
            {room.participant_count}/{room.max_participants}
          </span>
        </div>
        {room.description ? <p className="mt-1 line-clamp-1 text-[13px] text-muted">{room.description}</p> : room.hostName ? <p className="mt-1 text-[13px] text-muted">Hosted by {room.hostName}</p> : null}
        <p className="mt-3 text-[13px] font-medium text-[#A78BFA] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {full ? "Room is full" : `${cta} →`}
        </p>
      </div>
    </Link>
  );
}
