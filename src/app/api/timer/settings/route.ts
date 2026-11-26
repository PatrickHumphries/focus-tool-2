import { authed, body } from "@/server/http";
import { updateTimerSettings } from "@/server/services/timer";

export const PUT = authed(async ({ db, user, req }) => updateTimerSettings(db, user.id, await body(req)));
