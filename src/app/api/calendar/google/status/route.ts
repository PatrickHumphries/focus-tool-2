import { authed } from "@/server/http";
import { connectionStatus } from "@/server/services/google-calendar";

export const GET = authed(({ db, user }) => connectionStatus(db, user.id));
