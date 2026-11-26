import { authed, body, uuidParam } from "@/server/http";
import { deleteHabit, renameHabit } from "@/server/services/workspace";

export const PATCH = authed(async ({ db, user, req, params }) => renameHabit(db, user.id, uuidParam(params.id), await body(req)));
export const DELETE = authed(async ({ db, user, params }) => {
  await deleteHabit(db, user.id, uuidParam(params.id));
  return { ok: true };
});
