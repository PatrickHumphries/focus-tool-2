import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { TimerActionError } from "@/lib/timer";
import { currentUser, type SessionUser } from "./auth";
import { NotFoundError, ValidationError, type DB } from "./services/workspace";

type Ctx = { user: SessionUser; db: DB; req: Request; params: Record<string, string>; url: URL };

const noStore = { "cache-control": "no-store" };

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: noStore });
}

/**
 * Wraps a route handler so it only runs for a signed-in user. The user id
 * comes from the verified session, never from the request body or URL.
 */
export function authed(handler: (ctx: Ctx) => Promise<unknown>) {
  return async (req: Request, context: { params?: Promise<Record<string, string>> }) => {
    const user = await currentUser(req.headers);
    if (!user) return json({ error: "Sign in required" }, 401);
    try {
      const params = (await context?.params) ?? {};
      const result = await handler({ user, db: getDb(), req, params, url: new URL(req.url) });
      if (result instanceof Response) return result;
      return json(result ?? { ok: true });
    } catch (e) {
      if (e instanceof NotFoundError) return json({ error: e.message }, 404);
      if (e instanceof ValidationError) return json({ error: e.message }, 400);
      if (e instanceof TimerActionError) return json({ error: e.message }, 409);
      if (e instanceof SyntaxError) return json({ error: "Invalid JSON" }, 400);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text) return {};
  const v = JSON.parse(text);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ValidationError("Expected a JSON object");
  return v as Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuidParam(v: string | undefined): string {
  if (!v || !UUID.test(v)) throw new NotFoundError();
  return v;
}
