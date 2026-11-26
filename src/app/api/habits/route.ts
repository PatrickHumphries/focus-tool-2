import { authed, body } from "@/server/http";
import { createHabit, listHabits } from "@/server/services/workspace";

export const GET = authed(({ db, user, url }) => listHabits(db, user.id, url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? ""));
export const POST = authed(async ({ db, user, req }) => createHabit(db, user.id, await body(req)));
