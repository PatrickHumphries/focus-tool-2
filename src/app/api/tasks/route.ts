import { authed, body } from "@/server/http";
import { createTask, listTasks } from "@/server/services/workspace";

export const GET = authed(({ db, user, url }) =>
  listTasks(db, user.id, {
    view: url.searchParams.get("view") ?? undefined,
    today: url.searchParams.get("today") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  }),
);
export const POST = authed(async ({ db, user, req }) => createTask(db, user.id, await body(req)));
