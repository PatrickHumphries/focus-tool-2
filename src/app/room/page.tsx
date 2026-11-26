import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { getDb } from "@/db";
import { getRoom } from "@/server/services/workspace";
import { getTimer } from "@/server/services/timer";
import { Workspace, type PanelId } from "@/components/workspace/Workspace";
import { Providers } from "../providers";

export const dynamic = "force-dynamic";

const PANELS: PanelId[] = ["focus", "tasks", "notebook", "calendar", "customize", "habits", "history"];

export default async function RoomPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await currentUser();
  if (!user) redirect("/");
  const db = getDb();
  const [room, timer] = await Promise.all([getRoom(db, user.id), getTimer(db, user.id)]);
  const sp = await searchParams;
  const panel = PANELS.includes(sp.panel as PanelId) ? (sp.panel as PanelId) : null;
  return (
    <Providers>
      <Workspace user={{ name: user.name, email: user.email }} initialRoom={room} initialTimer={timer} initialPanel={panel} calendarNotice={sp.calendar ?? null} />
    </Providers>
  );
}
