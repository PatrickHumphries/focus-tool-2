import { authed, body } from "@/server/http";
import { createEvent, listEvents } from "@/server/services/workspace";

export const GET = authed(({ db, user, url }) => listEvents(db, user.id, url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? ""));
export const POST = authed(async ({ db, user, req }) => createEvent(db, user.id, await body(req)));
