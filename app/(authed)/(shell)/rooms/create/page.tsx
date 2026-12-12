import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { CreateRoomForm } from "@/components/rooms/create-room-form";

export const metadata: Metadata = { title: "Create room" };

export default function CreateRoomPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Create a room" description="Set the scene. You can change most of this later." />
      <CreateRoomForm />
    </div>
  );
}
