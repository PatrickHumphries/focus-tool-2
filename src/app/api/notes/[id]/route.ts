import { authed, body, uuidParam } from "@/server/http";
import { deleteNote, updateNote } from "@/server/services/workspace";

export const PATCH = authed(async ({ db, user, req, params }) => updateNote(db, user.id, uuidParam(params.id), await body(req)));
export const DELETE = authed(async ({ db, user, params }) => {
  await deleteNote(db, user.id, uuidParam(params.id));
  return { ok: true };
});
