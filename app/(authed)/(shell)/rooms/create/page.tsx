import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CreateRoomForm } from "@/components/rooms/create-room-form";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Create room" };

export default async function CreateRoomPage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("Create a room")} description={t("Set the scene. You can change most of this later.")} />
      <CreateRoomForm />
    </div>
  );
}
