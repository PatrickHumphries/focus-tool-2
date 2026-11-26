import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authed } from "@/server/http";
import { completeConnection } from "@/server/services/google-calendar";

const COOKIE = "lamplit_gcal_oauth";

/**
 * OAuth callback for the calendar connection. The pending request must belong
 * to the same signed-in user and match the state we issued.
 */
export const GET = authed(async ({ db, user, url }) => {
  const back = (result: string) => {
    const res = NextResponse.redirect(new URL(`/room?panel=calendar&calendar=${result}`, url));
    res.cookies.delete({ name: COOKIE, path: "/api/calendar/google" });
    return res;
  };
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  let pending: { state: string; verifier: string; userId: string; at: number } | null = null;
  try {
    pending = raw ? JSON.parse(raw) : null;
  } catch {
    pending = null;
  }
  const err = url.searchParams.get("error");
  if (err) return back(err === "access_denied" ? "declined" : "error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!pending || !code || !state || pending.state !== state || pending.userId !== user.id || Date.now() - pending.at > 600_000) {
    return back("expired");
  }
  try {
    await completeConnection(db, user.id, code, pending.verifier);
  } catch (e) {
    console.error("Google Calendar connection failed", e);
    return back("error");
  }
  return back("connected");
});
