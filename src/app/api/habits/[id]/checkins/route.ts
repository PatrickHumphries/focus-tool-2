import { authed, body, uuidParam } from "@/server/http";
import { setCheckin } from "@/server/services/workspace";

export const PUT = authed(async ({ db, user, req, params }) => {
  const b = await body(req);
  return setCheckin(db, user.id, uuidParam(params.id), String(b.day ?? ""), Boolean(b.done));
});
