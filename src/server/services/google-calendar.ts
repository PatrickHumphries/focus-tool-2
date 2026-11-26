/**
 * Google Calendar connection — deliberately separate from "Sign in with Google".
 * The user's app identity (Google or Apple) never changes; this only stores a
 * read-only grant for their primary calendar, server-side and encrypted.
 */
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { decrypt, encrypt } from "../crypto";
import { addDays, isDay } from "@/lib/dates";
import type { DB } from "./workspace";

const { calendarConnections } = schema;

export function googleCalendarConfig() {
  const base = (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return {
    clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "",
    scope: process.env.GOOGLE_CALENDAR_SCOPE || "https://www.googleapis.com/auth/calendar.events.owned.readonly",
    authorizeUrl: process.env.GOOGLE_OAUTH_AUTHORIZE_URL || "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: process.env.GOOGLE_OAUTH_TOKEN_URL || "https://oauth2.googleapis.com/token",
    revokeUrl: process.env.GOOGLE_OAUTH_REVOKE_URL || "https://oauth2.googleapis.com/revoke",
    apiUrl: (process.env.GOOGLE_CALENDAR_API_URL || "https://www.googleapis.com/calendar/v3").replace(/\/$/, ""),
    redirectUri: `${base}/api/calendar/google/callback`,
  };
}

export function isGoogleCalendarConfigured() {
  const c = googleCalendarConfig();
  return Boolean(c.clientId && c.clientSecret);
}

const b64url = (b: Buffer) => b.toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

/** PKCE + state for one connect attempt. Stored in an httpOnly cookie bound to the user. */
export function newAuthRequest(userId: string) {
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const c = googleCalendarConfig();
  const url = new URL(c.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: c.clientId,
    redirect_uri: c.redirectUri,
    response_type: "code",
    scope: c.scope,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return { url: url.toString(), cookie: JSON.stringify({ state, verifier, userId, at: Date.now() }) };
}

type TokenResponse = { access_token: string; expires_in?: number; refresh_token?: string; scope?: string; error?: string; error_description?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const c = googleCalendarConfig();
  const res = await fetch(c.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...params }).toString(),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || json.error) {
    const err = new Error(json.error_description || json.error || `Token endpoint returned ${res.status}`) as Error & { code?: string };
    err.code = json.error;
    throw err;
  }
  return json;
}

export async function completeConnection(db: DB, userId: string, code: string, verifier: string) {
  const c = googleCalendarConfig();
  const tok = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: c.redirectUri });
  const existing = await getConnectionRow(db, userId);
  const refresh = tok.refresh_token ?? (existing?.refreshTokenEnc ? decrypt(existing.refreshTokenEnc) : undefined);
  const values = {
    userId,
    provider: "google",
    accessTokenEnc: encrypt(tok.access_token),
    refreshTokenEnc: refresh ? encrypt(refresh) : null,
    expiresAt: new Date(Date.now() + (tok.expires_in ?? 3600) * 1000),
    scope: tok.scope ?? c.scope,
    status: "connected",
    updatedAt: new Date(),
  };
  await db.insert(calendarConnections).values(values).onConflictDoUpdate({ target: calendarConnections.userId, set: values });
  // Label the connection with the primary calendar's name (usually the account email).
  try {
    const res = await fetch(`${c.apiUrl}/calendars/primary/events?maxResults=1`, { headers: { authorization: `Bearer ${tok.access_token}` }, cache: "no-store" });
    if (res.ok) {
      const j = (await res.json()) as { summary?: string };
      if (j.summary) await db.update(calendarConnections).set({ accountLabel: j.summary }).where(eq(calendarConnections.userId, userId));
    }
  } catch {
    /* label is cosmetic */
  }
}

async function getConnectionRow(db: DB, userId: string) {
  const [row] = await db.select().from(calendarConnections).where(eq(calendarConnections.userId, userId));
  return row;
}

export async function connectionStatus(db: DB, userId: string) {
  const row = await getConnectionRow(db, userId);
  return {
    configured: isGoogleCalendarConfigured(),
    connected: Boolean(row),
    status: (row?.status ?? null) as "connected" | "needs_reconnect" | null,
    accountLabel: row?.accountLabel ?? null,
  };
}

class ReconnectRequired extends Error {}

async function accessToken(db: DB, userId: string): Promise<string | null> {
  const row = await getConnectionRow(db, userId);
  if (!row) return null;
  if (row.status === "needs_reconnect") throw new ReconnectRequired();
  if (row.accessTokenEnc && row.expiresAt && row.expiresAt.getTime() > Date.now() + 60_000) return decrypt(row.accessTokenEnc);
  if (!row.refreshTokenEnc) {
    await db.update(calendarConnections).set({ status: "needs_reconnect" }).where(eq(calendarConnections.userId, userId));
    throw new ReconnectRequired();
  }
  try {
    const tok = await tokenRequest({ grant_type: "refresh_token", refresh_token: decrypt(row.refreshTokenEnc) });
    await db
      .update(calendarConnections)
      .set({ accessTokenEnc: encrypt(tok.access_token), expiresAt: new Date(Date.now() + (tok.expires_in ?? 3600) * 1000), updatedAt: new Date() })
      .where(eq(calendarConnections.userId, userId));
    return tok.access_token;
  } catch (e) {
    if ((e as { code?: string }).code === "invalid_grant") {
      await db.update(calendarConnections).set({ status: "needs_reconnect" }).where(eq(calendarConnections.userId, userId));
      throw new ReconnectRequired();
    }
    throw e;
  }
}

export type ExternalEvent = {
  id: string;
  title: string;
  allDay: boolean;
  startDate: string | null;
  endDate: string | null; // inclusive
  startAt: string | null;
  endAt: string | null;
  link: string | null;
};

type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

export function mapGoogleEvent(e: GEvent): ExternalEvent | null {
  if (e.status === "cancelled" || !e.start) return null;
  if (e.start.date) {
    // Google's all-day end date is exclusive; store inclusive calendar dates.
    const endExclusive = e.end?.date && isDay(e.end.date) ? e.end.date : addDays(e.start.date, 1);
    return {
      id: e.id,
      title: e.summary || "(No title)",
      allDay: true,
      startDate: e.start.date,
      endDate: addDays(endExclusive, -1) < e.start.date ? e.start.date : addDays(endExclusive, -1),
      startAt: null,
      endAt: null,
      link: e.htmlLink ?? null,
    };
  }
  if (!e.start.dateTime) return null;
  return {
    id: e.id,
    title: e.summary || "(No title)",
    allDay: false,
    startDate: null,
    endDate: null,
    startAt: new Date(e.start.dateTime).toISOString(),
    endAt: new Date(e.end?.dateTime ?? e.start.dateTime).toISOString(),
    link: e.htmlLink ?? null,
  };
}

export type ExternalEventsResult =
  | { state: "not_connected"; events: [] }
  | { state: "needs_reconnect"; events: [] }
  | { state: "unavailable"; events: []; message: string }
  | { state: "ok"; events: ExternalEvent[] };

/** Events on the primary calendar overlapping [from, to]; recurring series are expanded. */
export async function listExternalEvents(db: DB, userId: string, from: string, to: string): Promise<ExternalEventsResult> {
  let token: string | null;
  try {
    token = await accessToken(db, userId);
  } catch (e) {
    if (e instanceof ReconnectRequired) return { state: "needs_reconnect", events: [] };
    return { state: "unavailable", events: [], message: "Google Calendar is unavailable right now." };
  }
  if (!token) return { state: "not_connected", events: [] };
  const c = googleCalendarConfig();
  const out: ExternalEvent[] = [];
  let pageToken: string | undefined;
  try {
    for (let page = 0; page < 10; page++) {
      const q = new URLSearchParams({
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
        timeMin: new Date(addDays(from, -1) + "T00:00:00Z").toISOString(),
        timeMax: new Date(addDays(to, 2) + "T00:00:00Z").toISOString(),
      });
      if (pageToken) q.set("pageToken", pageToken);
      const res = await fetch(`${c.apiUrl}/calendars/primary/events?${q}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
      if (res.status === 401) {
        await db.update(calendarConnections).set({ status: "needs_reconnect" }).where(eq(calendarConnections.userId, userId));
        return { state: "needs_reconnect", events: [] };
      }
      if (!res.ok) return { state: "unavailable", events: [], message: `Google Calendar is unavailable right now (status ${res.status}).` };
      const j = (await res.json()) as { items?: GEvent[]; nextPageToken?: string };
      for (const item of j.items ?? []) {
        const m = mapGoogleEvent(item);
        if (m) out.push(m);
      }
      pageToken = j.nextPageToken;
      if (!pageToken) break;
    }
  } catch {
    return { state: "unavailable", events: [], message: "Google Calendar is unavailable right now." };
  }
  return { state: "ok", events: out };
}

export async function disconnect(db: DB, userId: string) {
  const row = await getConnectionRow(db, userId);
  if (!row) return;
  const c = googleCalendarConfig();
  const tok = row.refreshTokenEnc ? decrypt(row.refreshTokenEnc) : row.accessTokenEnc ? decrypt(row.accessTokenEnc) : null;
  if (tok) {
    // Best effort: revoke the grant at Google. Local removal happens regardless.
    await fetch(c.revokeUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: tok }).toString(),
      cache: "no-store",
    }).catch(() => {});
  }
  await db.delete(calendarConnections).where(eq(calendarConnections.userId, userId));
}
