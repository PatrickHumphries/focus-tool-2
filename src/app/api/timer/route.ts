import { authed, body } from "@/server/http";
import { getTimer, timerAction } from "@/server/services/timer";
import { ValidationError } from "@/server/services/workspace";
import type { TimerAction } from "@/lib/timer";

const ACTIONS = ["start", "pause", "resume", "skip", "end", "complete"];

export const GET = authed(({ db, user }) => getTimer(db, user.id));
export const POST = authed(async ({ db, user, req }) => {
  const b = await body(req);
  if (typeof b.action !== "string" || !ACTIONS.includes(b.action)) throw new ValidationError("Unknown action");
  return timerAction(db, user.id, { type: b.action } as TimerAction);
});
