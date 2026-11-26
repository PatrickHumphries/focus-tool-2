import { authed, body } from "@/server/http";
import { createNote, listNotes } from "@/server/services/workspace";

export const GET = authed(({ db, user, url }) => listNotes(db, user.id, url.searchParams.get("q") ?? undefined));
export const POST = authed(async ({ db, user, req }) => createNote(db, user.id, await body(req)));
