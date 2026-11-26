import { authed, body, uuidParam } from "@/server/http";
import { deleteTask, updateTask } from "@/server/services/workspace";

export const PATCH = authed(async ({ db, user, req, params }) => updateTask(db, user.id, uuidParam(params.id), await body(req)));
export const DELETE = authed(async ({ db, user, params }) => {
  await deleteTask(db, user.id, uuidParam(params.id));
  return { ok: true };
});
