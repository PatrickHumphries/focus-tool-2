import { authed } from "@/server/http";
import { listExternalEvents } from "@/server/services/google-calendar";
import { ValidationError } from "@/server/services/workspace";
import { isDay } from "@/lib/dates";

export const GET = authed(({ db, user, url }) => {
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (!isDay(from) || !isDay(to)) throw new ValidationError("from/to required");
  return listExternalEvents(db, user.id, from, to);
});
