import "server-only";
import { createSign } from "node:crypto";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { getDb, schema } from "@/db";

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/**
 * Apple's "client secret" is a short-lived ES256 JWT signed with your .p8 key.
 * If APPLE_CLIENT_SECRET is provided it is used as-is; otherwise one is signed
 * here from APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY (valid ~180 days).
 */
export function appleClientSecret(): string | undefined {
  if (process.env.APPLE_CLIENT_SECRET) return process.env.APPLE_CLIENT_SECRET;
  const { APPLE_TEAM_ID: team, APPLE_KEY_ID: kid, APPLE_PRIVATE_KEY: key, APPLE_CLIENT_ID: sub } = process.env;
  if (!team || !kid || !key || !sub) return undefined;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "ES256", kid }));
  const payload = b64url(JSON.stringify({ iss: team, iat: now, exp: now + 180 * 24 * 3600, aud: "https://appleid.apple.com", sub }));
  const signer = createSign("SHA256");
  signer.update(`${header}.${payload}`);
  const sig = signer.sign({ key: key.replace(/\\n/g, "\n"), dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${b64url(sig)}`;
}

export function configuredProviders() {
  return {
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    apple: Boolean(process.env.APPLE_CLIENT_ID && appleClientSecret()),
  };
}

export function authOptions(): BetterAuthOptions {
  const providers = configuredProviders();
  const socialProviders: BetterAuthOptions["socialProviders"] = {};
  if (providers.google) {
    socialProviders.google = {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // Sign-in only needs identity; calendar access is a separate, explicit connection.
      scope: ["openid", "email", "profile"],
    };
  }
  if (providers.apple) {
    socialProviders.apple = {
      clientId: process.env.APPLE_CLIENT_ID!,
      clientSecret: appleClientSecret()!,
      ...(process.env.APPLE_APP_BUNDLE_IDENTIFIER ? { appBundleIdentifier: process.env.APPLE_APP_BUNDLE_IDENTIFIER } : {}),
    };
  }
  return {
    appName: "Lamplit",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    socialProviders,
    // Apple posts the OAuth response back from its own origin.
    trustedOrigins: ["https://appleid.apple.com"],
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    // No passwords: identity comes only from Google or Apple.
    emailAndPassword: { enabled: false },
    plugins: [nextCookies()],
  };
}

type Auth = ReturnType<typeof betterAuth>;
const g = globalThis as unknown as { __lamplitAuth?: Auth };

export function getAuth(): Auth {
  if (!g.__lamplitAuth) g.__lamplitAuth = betterAuth(authOptions());
  return g.__lamplitAuth;
}

export type SessionUser = { id: string; name: string; email: string; image?: string | null };

/** Resolve the signed-in user for the current request, or null. */
export async function currentUser(reqHeaders?: Headers): Promise<SessionUser | null> {
  const h = reqHeaders ?? (await headers());
  const s = await getAuth().api.getSession({ headers: h });
  if (!s?.user) return null;
  return { id: s.user.id, name: s.user.name, email: s.user.email, image: s.user.image };
}
