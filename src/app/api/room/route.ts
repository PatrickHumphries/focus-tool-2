import { authed, body } from "@/server/http";
import { getRoom, saveRoom } from "@/server/services/workspace";
import type { RoomState } from "@/lib/room";

export const GET = authed(({ db, user }) => getRoom(db, user.id));
export const PUT = authed(async ({ db, user, req }) => saveRoom(db, user.id, (await body(req)) as Partial<RoomState>));
