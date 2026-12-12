"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { EV } from "@/lib/shared/protocol";
import { ensureConnected, getSocket } from "@/lib/socket";

type ConnState = "connecting" | "online" | "offline";
interface PresenceCtx {
  online: Set<string>;
  connection: ConnState;
}
const Ctx = createContext<PresenceCtx>({ online: new Set(), connection: "connecting" });

export function PresenceProvider({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [connection, setConnection] = useState<ConnState>("connecting");

  useEffect(() => {
    const s = ensureConnected();
    const onConnect = () => setConnection("online");
    const onDisconnect = () => setConnection("offline");
    const onInit = (ids: string[]) => setOnline(new Set(ids));
    const onUpdate = ({ userId, online: isOn }: { userId: string; online: boolean }) =>
      setOnline((prev) => {
        const next = new Set(prev);
        if (isOn) next.add(userId);
        else next.delete(userId);
        return next;
      });
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onDisconnect);
    s.on(EV.presenceInit, onInit);
    s.on(EV.presence, onUpdate);
    if (s.connected) setConnection("online");
    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onDisconnect);
      s.off(EV.presenceInit, onInit);
      s.off(EV.presence, onUpdate);
    };
  }, []);

  const value = useMemo(() => ({ online, connection }), [online, connection]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const usePresence = () => useContext(Ctx);
export { getSocket };
