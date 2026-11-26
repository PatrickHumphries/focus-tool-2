import { NextResponse } from "next/server";
import { authed } from "@/server/http";
import { isGoogleCalendarConfigured, newAuthRequest } from "@/server/services/google-calendar";

const COOKIE = "lamplit_gcal_oauth";

/** Starts the separate "Connect Google Calendar" consent flow for the signed-in user. */
export const GET = authed(async ({ user, url }) => {
  if (!isGoogleCalendarConfigured()) {
    return NextResponse.redirect(new URL("/room?panel=calendar&calendar=not_configured", url));
  }
  const { url: target, cookie } = newAuthRequest(user.id);
  const res = NextResponse.redirect(target);
  res.cookies.set(COOKIE, cookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
    path: "/api/calendar/google",
    maxAge: 600,
  });
  return res;
});
