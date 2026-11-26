/**
 * Fixture stand-in for Google's OAuth and Calendar endpoints, used only by the
 * end-to-end tests. It implements just enough of each endpoint to exercise the
 * app's real code path: consent redirect (or denial), code + refresh token
 * exchange, events.list with singleEvents expansion, and token revocation.
 *
 *   npx tsx tests/fixtures/google-mock.ts   (listens on GOOGLE_MOCK_PORT, default 3999)
 */
import { createServer } from "node:http";

const PORT = Number(process.env.GOOGLE_MOCK_PORT ?? 3999);
const state = { deny: false, down: false, revoked: [] as string[], lastScope: "", issued: 0 };

/** Fixture events relative to "now" so they always land in the visible month. */
function fixtureEvents() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const day = (d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const items: Record<string, unknown>[] = [
    // All-day event on the 12th (end date is exclusive in Google's API)
    { id: "allday-1", status: "confirmed", summary: "Fixture Holiday", start: { date: day(12) }, end: { date: day(13) }, htmlLink: "https://calendar.google.com/x" },
    // Timed event on the 14th at 15:00 UTC
    { id: "timed-1", status: "confirmed", summary: "Fixture Standup", start: { dateTime: `${day(14)}T15:00:00Z` }, end: { dateTime: `${day(14)}T15:30:00Z` } },
    { id: "cancelled-1", status: "cancelled", summary: "Should not show", start: { date: day(15) }, end: { date: day(16) } },
  ];
  // A weekly recurring series, already expanded into instances (singleEvents=true)
  for (const d of [3, 10, 17, 24]) {
    items.push({
      id: `weekly_${d}`,
      recurringEventId: "weekly",
      status: "confirmed",
      summary: "Fixture Weekly Walk",
      start: { dateTime: `${day(d)}T18:00:00Z` },
      end: { dateTime: `${day(d)}T19:00:00Z` },
    });
  }
  return items;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const body = await new Promise<string>((resolve) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => resolve(b));
  });
  const json = (code: number, data: unknown) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  };

  if (url.pathname === "/__control") {
    Object.assign(state, JSON.parse(body || "{}"));
    return json(200, state);
  }
  if (url.pathname === "/__state") return json(200, state);

  if (url.pathname === "/o/oauth2/v2/auth") {
    // Consent screen: immediately "approve" (or deny) and bounce back.
    const redirect = new URL(url.searchParams.get("redirect_uri")!);
    state.lastScope = url.searchParams.get("scope") ?? "";
    redirect.searchParams.set("state", url.searchParams.get("state") ?? "");
    if (state.deny) redirect.searchParams.set("error", "access_denied");
    else redirect.searchParams.set("code", "fixture-code");
    res.writeHead(302, { location: redirect.toString() });
    return res.end();
  }
  if (url.pathname === "/token" && req.method === "POST") {
    const p = new URLSearchParams(body);
    if (p.get("grant_type") === "authorization_code") {
      if (p.get("code") !== "fixture-code" || !p.get("code_verifier")) return json(400, { error: "invalid_grant" });
      state.issued++;
      return json(200, { access_token: `fixture-access-${state.issued}`, refresh_token: "fixture-refresh", expires_in: 3600, scope: state.lastScope, token_type: "Bearer" });
    }
    if (p.get("grant_type") === "refresh_token") {
      if (state.revoked.includes(p.get("refresh_token") ?? "")) return json(400, { error: "invalid_grant" });
      return json(200, { access_token: `fixture-access-r${++state.issued}`, expires_in: 3600 });
    }
    return json(400, { error: "unsupported_grant_type" });
  }
  if (url.pathname === "/revoke" && req.method === "POST") {
    state.revoked.push(new URLSearchParams(body).get("token") ?? "");
    return json(200, {});
  }
  if (url.pathname === "/calendar/v3/calendars/primary/events") {
    if (state.down) return json(503, { error: { message: "backend error" } });
    const auth = req.headers.authorization ?? "";
    if (!auth.startsWith("Bearer fixture-access")) return json(401, { error: { code: 401 } });
    if (url.searchParams.get("maxResults") === "1") return json(200, { summary: "fixture.person@gmail.com", items: [] });
    if (url.searchParams.get("singleEvents") !== "true") return json(400, { error: "expected singleEvents=true" });
    const min = Date.parse(url.searchParams.get("timeMin") ?? "1970-01-01");
    const max = Date.parse(url.searchParams.get("timeMax") ?? "2999-01-01");
    const items = fixtureEvents().filter((e) => {
      const s = e.start as { date?: string; dateTime?: string };
      const t = Date.parse(s.dateTime ?? `${s.date}T00:00:00Z`);
      return t >= min - 86400000 && t <= max;
    });
    return json(200, { summary: "fixture.person@gmail.com", items });
  }
  json(404, { error: "not found" });
});

server.listen(PORT, () => console.log(`google-mock listening on ${PORT}`));
