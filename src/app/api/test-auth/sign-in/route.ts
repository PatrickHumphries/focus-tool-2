/**
 * TEST-ONLY sign-in for automated journeys with isolated fixture identities.
 *
 * Disabled (404) unless TEST_AUTH_SECRET is set on the server AND the request
 * carries the same value in `x-test-auth-secret`. It never runs in a normal
 * deployment because TEST_AUTH_SECRET is not set there. Sessions it creates
 * are ordinary Better Auth sessions, so the real gate still applies everywhere.
 */
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { eq, and } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { authOptions } from "@/server/auth";

export const dynamic = "force-dynamic";

function enabled(req: Request) {
  const secret = process.env.TEST_AUTH_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = req.headers.get("x-test-auth-secret") ?? "";
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

const g = globalThis as unknown as { __lamplitTestAuth?: ReturnType<typeof makeTestAuth> };
function makeTestAuth() {
  return betterAuth({ ...authOptions(), plugins: [testUtils()] });
}

export async function POST(req: Request) {
  if (!enabled(req)) return new NextResponse("Not found", { status: 404 });
  const input = (await req.json().catch(() => ({}))) as { email?: string; name?: string; provider?: string };
  const email = String(input.email ?? "").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return NextResponse.json({ error: "email required" }, { status: 400 });
  const provider = input.provider === "apple" ? "apple" : "google";

  g.__lamplitTestAuth ??= makeTestAuth();
  const ctx = await g.__lamplitTestAuth.$context;
  const db = getDb();

  let [u] = await db.select().from(schema.user).where(eq(schema.user.email, email));
  if (!u) {
    const created = await ctx.test.saveUser(ctx.test.createUser({ email, name: input.name ?? email.split("@")[0], emailVerified: true }));
    [u] = await db.select().from(schema.user).where(eq(schema.user.id, created.id));
  }
  // Give the fixture identity a provider account just like a real social sign-in would.
  const [acct] = await db
    .select()
    .from(schema.account)
    .where(and(eq(schema.account.userId, u.id), eq(schema.account.providerId, provider)));
  if (!acct) {
    await db.insert(schema.account).values({
      id: crypto.randomUUID(),
      accountId: `fixture-${provider}-${u.id}`,
      providerId: provider,
      userId: u.id,
    });
  }

  const login = await ctx.test.login({ userId: u.id });
  const res = NextResponse.json({ userId: u.id, email: u.email, provider });
  for (const c of login.cookies) {
    res.cookies.set(c.name, c.value, {
      path: c.path,
      httpOnly: c.httpOnly,
      secure: c.secure,
      sameSite: (c.sameSite?.toLowerCase() as "lax" | "strict" | "none") ?? "lax",
      expires: c.expires ? new Date(c.expires * (c.expires < 1e12 ? 1000 : 1)) : undefined,
    });
  }
  return res;
}
