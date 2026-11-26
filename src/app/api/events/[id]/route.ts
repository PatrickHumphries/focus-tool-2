import { authed, body, uuidParam } from "@/server/http";
import { deleteEvent, updateEvent } from "@/server/services/workspace";

export const PATCH = authed(async ({ db, user, req, params }) => updateEvent(db, user.id, uuidParam(params.id), await body(req)));
export const DELETE = authed(async ({ db, user, params }) => {
  await deleteEvent(db, user.id, uuidParam(params.id));
  return { ok: true };
});
