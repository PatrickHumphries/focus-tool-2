import { authed } from "@/server/http";
import { disconnect } from "@/server/services/google-calendar";

export const POST = authed(async ({ db, user }) => {
  await disconnect(db, user.id);
  return { ok: true };
});
