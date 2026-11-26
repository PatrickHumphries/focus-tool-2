"use client";

import { useState } from "react";
import { RoomScene } from "@/components/room/RoomScene";
import { DEFAULT_ROOM_STATE } from "@/lib/room";
import { authClient } from "@/lib/auth-client";

type Providers = { google: boolean; apple: boolean };

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
const AppleMark = () => (
  <svg width="16" height="18" viewBox="0 0 814 1000" aria-hidden="true" fill="currentColor">
    <path d="M788 341c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-77 0-104 41-167 41s-106-57-156-128C44 790 0 663 0 543c0-194 126-297 250-297 66 0 121 43 162 43 40 0 102-46 177-46 29 0 132 3 199 98zM554 160c31-37 53-88 53-139 0-7-1-14-2-20-50 2-110 34-146 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 9 2 14 2 45 0 102-30 134-72z" />
  </svg>
);

export function SignIn({ providers, error }: { providers: Providers; error: string | null }) {
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(error ? "Sign-in didn't complete. Please try again." : null);

  const go = async (provider: "google" | "apple") => {
    setPending(provider);
    setFailed(null);
    try {
      const res = await authClient.signIn.social({ provider, callbackURL: "/room", errorCallbackURL: "/?error=signin" });
      if (res?.error) throw new Error(res.error.message);
    } catch (e) {
      setFailed((e as Error).message || "Sign-in didn't complete. Please try again.");
      setPending(null);
    }
  };

  return (
    <div className="signin">
      <div className="signin-room" aria-hidden="true">
        <RoomScene state={DEFAULT_ROOM_STATE} interactive={false} />
      </div>
      <main className="signin-card">
        <h1 className="brand">Lamplit</h1>
        <p className="tagline">A warm little room to get real work done in.</p>
        <p className="muted small">Focus timer, tasks, a notebook, habits and a calendar — with the lamp on and the sun going down outside.</p>
        <div className="signin-buttons">
          <button type="button" className="provider google" onClick={() => go("google")} disabled={!providers.google || pending !== null}>
            <GoogleMark />
            {pending === "google" ? "Opening Google…" : "Continue with Google"}
          </button>
          <button type="button" className="provider apple" onClick={() => go("apple")} disabled={!providers.apple || pending !== null}>
            <AppleMark />
            {pending === "apple" ? "Opening Apple…" : "Continue with Apple"}
          </button>
        </div>
        {(!providers.google || !providers.apple) && (
          <p className="muted small" role="note">
            {!providers.google && !providers.apple
              ? "Sign-in providers aren't configured on this server yet. See the README to add Google and Apple credentials."
              : `${!providers.google ? "Google" : "Apple"} sign-in isn't configured on this server yet.`}
          </p>
        )}
        {failed && (
          <p className="error" role="alert">
            {failed}
          </p>
        )}
      </main>
    </div>
  );
}
